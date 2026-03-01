const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// Entity classes
class Entity {
    constructor(x, y, type, id = null) {
        this.id = id || this.generateId();
        this.x = x;
        this.y = y;
        this.type = type;
        this.width = 1;
        this.height = 1;
        this.visible = true;
        this.createdAt = Date.now();
    }
    
    generateId() {
        return 'entity_' + Math.random().toString(36).substr(2, 9);
    }
    
    update(deltaTime) {
        // Override in subclasses
    }
    
    moveTo(newX, newY) {
        this.x = newX;
        this.y = newY;
    }
    
    serialize() {
        return {
            id: this.id,
            type: this.type,
            x: this.x,
            y: this.y,
            width: this.width,
            height: this.height,
            visible: this.visible
        };
    }
}

class Player extends Entity {
    constructor(x, y, name, socketId) {
        super(x, y, 'player');
        this.name = name;
        this.socketId = socketId;
        this.facing = 'down';
        this.tools = ['hoe', 'watering_can', 'seeds'];
        this.inventory = [];
        
        // Land system
        this.landId = null;
        this.landX = null;
        this.landY = null;
        this.landWidth = 12; // Increased from 8 to 12
        this.landHeight = 12; // Increased from 8 to 12
    }
    
    generateId() {
        // Override to use socket ID instead of random ID
        return this.socketId;
    }
    
    move(direction) {
        let newX = this.x;
        let newY = this.y;
        
        switch(direction) {
            case 'up': newY--; break;
            case 'down': newY++; break;
            case 'left': newX--; break;
            case 'right': newX++; break;
        }
        
        this.facing = direction;
        this.moveTo(newX, newY);
    }
    
    assignLand(landId, landX, landY) {
        this.landId = landId;
        this.landX = landX;
        this.landY = landY;
        console.log(`Player ${this.name} assigned land ${landId} at (${landX}, ${landY})`);
    }
    
    useTool(tool, context) {
        let targetX = this.x;
        let targetY = this.y;
        
        // Get tile in front of player
        switch(this.facing) {
            case 'up': targetY--; break;
            case 'down': targetY++; break;
            case 'left': targetX--; break;
            case 'right': targetX++; break;
        }
        
        const tile = context.getTile(targetX, targetY);
        if (!tile) return;
        
        switch(tool) {
            case 'hoe':
                if (!tile.tilled && tile.type === 'grass') {
                    tile.tilled = true;
                    return { type: 'tileUpdate', tile };
                }
                break;
                case 'watering_can':
                if (tile.tilled && !tile.watered) {
                    tile.watered = true;
                    return { type: 'tileUpdate', tile };
                }
                break;
            case 'seeds':
                if (tile.tilled && !tile.planted) {
                    tile.planted = true;
                    tile.crop = 'crop';
                    tile.growth = 0;
                    return { type: 'tileUpdate', tile };
                }
                break;
            case 'scythe':
                if (tile.planted && tile.growth >= 100) {
                    this.inventory.push(tile.crop);
                    tile.planted = false;
                    tile.crop = null;
                    tile.growth = 0;
                    return { 
                        type: 'tileUpdate', 
                        tile,
                        inventory: this.inventory 
                    };
                }
                break;
        }
        
        return null;
    }
    
    serialize() {
        return {
            ...super.serialize(),
            name: this.name,
            socketId: this.socketId,
            facing: this.facing,
            tools: this.tools,
            inventory: this.inventory,
            landId: this.landId,
            landX: this.landX,
            landY: this.landY,
            landWidth: this.landWidth,
            landHeight: this.landHeight
        };
    }
}

class Animal extends Entity {
    constructor(x, y, animalType) {
        super(x, y, 'animal');
        this.animalType = animalType;
        this.health = 100;
        this.happiness = 50;
        this.lastMoveTime = 0;
        this.moveInterval = 3000;
        this.moveRadius = 5;
        this.originX = x;
        this.originY = y;
    }
    
    update(deltaTime) {
        if (Date.now() - this.lastMoveTime > this.moveInterval) {
            this.randomMove();
            this.lastMoveTime = Date.now();
        }
    }
    
    randomMove() {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * 2;
        const newX = Math.round(this.x + Math.cos(angle) * distance);
        const newY = Math.round(this.y + Math.sin(angle) * distance);
        
        const distFromOrigin = Math.sqrt(
            Math.pow(newX - this.originX, 2) + 
            Math.pow(newY - this.originY, 2)
        );
        
        if (distFromOrigin <= this.moveRadius) {
            this.moveTo(newX, newY);
        }
    }
    
    serialize() {
        return {
            ...super.serialize(),
            animalType: this.animalType,
            health: this.health,
            happiness: this.happiness
        };
    }
}

// Entity Factory
class EntityFactory {
    static createPlayer(x, y, name, socketId) {
        return new Player(x, y, name, socketId, socketId);
    }
    
    static createAnimal(x, y, animalType) {
        return new Animal(x, y, animalType);
    }
}

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Land management system
const lands = new Map(); // landId -> {x, y, width, height, assignedTo}
const LAND_SIZE = 12; // Increased from 8 to 12

/**
 * Generate unique land ID
 * @returns {string} Unique land identifier
 */
function generateLandId() {
    return 'land_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

/**
 * Generate diverse terrain for land
 * @param {number} width - Land width
 * @param {number} height - Land height
 * @returns {Array} 2D terrain array
 */
function generateTerrain(width, height) {
    const terrain = [];
    const terrainTypes = ['grass', 'forest', 'stone', 'water', 'sand'];
    
    for (let y = 0; y < height; y++) {
        terrain[y] = [];
        for (let x = 0; x < width; x++) {
            // Create patches of different terrain
            const baseType = terrainTypes[Math.floor(Math.random() * terrainTypes.length)];
            
            // Add some variation with noise
            const noise = Math.random();
            if (noise < 0.1) {
                terrain[y][x] = 'water';
            } else if (noise < 0.2) {
                terrain[y][x] = 'sand';
            } else if (noise < 0.4) {
                terrain[y][x] = 'stone';
            } else if (noise < 0.6) {
                terrain[y][x] = 'forest';
            } else {
                terrain[y][x] = baseType;
            }
        }
    }
    
    return terrain;
}

/**
 * Assign land to player with diverse terrain
 * @param {Player} player - Player entity
 * @returns {Object|null} Land assignment or null
 */
function assignLandToPlayer(player) {
    // Find an unassigned land near player spawn
    const availableLands = Array.from(lands.entries())
        .filter(([id, land]) => !land.assignedTo)
        .map(([id, land]) => ({ id, ...land }));
    
    if (availableLands.length === 0) {
        // Generate new land with diverse terrain
        const landId = generateLandId();
        const landX = Math.floor(Math.random() * 30) - 15; // Wider spawn area
        const landY = Math.floor(Math.random() * 30) - 15;
        
        const terrain = generateTerrain(LAND_SIZE, LAND_SIZE);
        
        lands.set(landId, {
            x: landX,
            y: landY,
            width: LAND_SIZE,
            height: LAND_SIZE,
            terrain: terrain,
            assignedTo: player.id
        });
        
        console.log(`Generated new land ${landId} with diverse terrain at (${landX}, ${landY})`);
        return { landId, landX, landY };
    }
    
    // Find nearest unassigned land
    let nearestLand = null;
    let nearestDist = Infinity;
    
    availableLands.forEach(current => {
        const dist = Math.sqrt(
            Math.pow(current.x - player.x, 2) + 
            Math.pow(current.y - player.y, 2)
        );
        if (dist < nearestDist) {
            nearestDist = dist;
            nearestLand = current;
        }
    });
    
    if (nearestLand) {
        lands.set(nearestLand.id, {
            ...nearestLand,
            assignedTo: player.id
        });
        
        return { landId: nearestLand.id, landX: nearestLand.x, landY: nearestLand.y };
    }
    
    return null;
}

// Game state
const gameState = {
  instances: new Map() // instanceId -> GameInstance
};

// Socket to instance mapping for direct lookups
const socketToInstance = new Map(); // socketId -> instanceId

// Game Instance Class
class GameInstance {
  constructor(id, type = 'default') {
    this.id = id;
    this.type = type;
    this.entities = new Map(); // entityId -> entity
    this.chunks = new Map(); // chunkKey -> chunk
    this.time = 6; // Start at 6 AM
    this.day = 1;
    this.season = 'spring';
  }
  
  addEntity(entity) {
    this.entities.set(entity.id, entity);
    console.log(`Entity ${entity.id} added to instance ${this.id}`);
  }
  
  removeEntity(entityId) {
    const removed = this.entities.delete(entityId);
    if (removed) {
      console.log(`Entity ${entityId} removed from instance ${this.id}`);
    }
    return removed;
  }
  
  getEntity(entityId) {
    return this.entities.get(entityId);
  }
  
  serializeEntities() {
    return Array.from(this.entities.values()).map(entity => entity.serialize());
  }
}

// Create default instances on server start
const overworldInstance = new GameInstance('overworld', 'overworld');
const townMainInstance = new GameInstance('town_main', 'town');

// Add instances to gameState
gameState.instances.set('overworld', overworldInstance);
gameState.instances.set('town_main', townMainInstance);

console.log('Created default game instances:', Array.from(gameState.instances.keys()));

// Chunk configuration
const CHUNK_SIZE = 16;
const RENDER_DISTANCE = 2; // chunks to load around player

// Generate chunk key from coordinates
function getChunkKey(x, y) {
  return `${Math.floor(x / CHUNK_SIZE)},${Math.floor(y / CHUNK_SIZE)}`;
}

// Generate chunk data
function generateChunk(chunkX, chunkY) {
  const chunk = {
    x: chunkX,
    y: chunkY,
    tiles: []
  };
  
  const startX = chunkX * CHUNK_SIZE;
  const startY = chunkY * CHUNK_SIZE;
  
  for (let y = 0; y < CHUNK_SIZE; y++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      const worldX = startX + x;
}
}
        
return chunk;
}

// Get chunk from instance
function getChunk(instance, chunkX, chunkY) {
const chunkKey = getChunkKey(chunkX, chunkY);
let chunk = instance.chunks.get(chunkKey);
        
if (!chunk) {
chunk = generateChunk(chunkX, chunkY);
instance.chunks.set(chunkKey, chunk);
}
        
return chunk;
}

// Get tile at specific coordinates from instance
function getTile(instance, x, y) {
const chunkX = Math.floor(x / CHUNK_SIZE);
const chunkY = Math.floor(y / CHUNK_SIZE);
const chunk = getChunk(instance, chunkX, chunkY);
        
return chunk.tiles.find(tile => 
tile.x === x && tile.y === y
);
}

// Get chunks around player for rendering
function getChunksAroundPlayer(instance, playerX, playerY) {
  const centerChunkX = Math.floor(playerX / CHUNK_SIZE);
  const centerChunkY = Math.floor(playerY / CHUNK_SIZE);
  const chunks = [];
  
  for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx++) {
    for (let dy = -RENDER_DISTANCE; dy <= RENDER_DISTANCE; dy++) {
      const chunk = getChunk(instance, centerChunkX + dx, centerChunkY + dy);
      chunks.push(chunk);
    }
  }
  
  return chunks;
}

// Update game time
function updateGameTime() {
  // Update time for all instances
  gameState.instances.forEach(instance => {
    instance.time++;
    
    // Every 100 time units = 1 day
    if (instance.time % 100 === 0) {
      instance.day++;
      
      // Reset watered status for new day
      instance.chunks.forEach(chunk => {
        chunk.tiles.forEach(tile => {
          if (tile.watered) {
            tile.watered = false;
            if (tile.planted && tile.growth < 100) {
              tile.growth = Math.min(100, tile.growth + 20);
            }
          }
        });
      });
    }
    
    // Broadcast time update to instance only
    io.to(instance.id).emit('timeUpdate', {
      time: instance.time,
      day: instance.day,
      season: instance.season
    });
  });
}

// Get or create farm instance for a user
function getOrCreateFarmInstance(userId) {
  const instanceId = `farm_${userId}`;
  
  // Check if instance already exists
  let instance = gameState.instances.get(instanceId);
  
  if (!instance) {
    // Create new farm instance
    instance = new GameInstance(instanceId, 'farm');
    gameState.instances.set(instanceId, instance);
    console.log(`Created new farm instance: ${instanceId} for user: ${userId}`);
  } else {
    console.log(`Using existing farm instance: ${instanceId} for user: ${userId}`);
  }
  
  return instance;
}

// Find instance that contains a specific socket ID
function findInstanceBySocketId(socketId) {
  const instanceId = socketToInstance.get(socketId);
  if (!instanceId) {
    return null;
  }
  
  const instance = gameState.instances.get(instanceId);
  if (!instance) {
    return null;
  }
  
  const player = Array.from(instance.entities.values())
    .find(e => e.type === 'player' && e.socketId === socketId);
  
  return player ? { instance, player } : null;
}

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  
  // Handle user hydration (returning users)
  socket.on('hydrateUser', (data) => {
    const { userId, userName } = data;
    
    // Get user's farm instance
    const farmInstance = getOrCreateFarmInstance(userId);
    
    // Check if user exists in this instance
    const existingEntity = Array.from(farmInstance.entities.values())
      .find(e => e.type === 'player' && e.userId === userId);
    
    if (existingEntity) {
      // User exists, update socket connection
      existingEntity.socketId = socket.id;
      
      // Update socket-to-instance mapping
      socketToInstance.set(socket.id, farmInstance.id);
      
      // Join socket to instance room
      socket.join(farmInstance.id);
      
      // Send success response
      socket.emit('hydrationSuccess', existingEntity);
      
      // Send current world state
      const chunks = getChunksAroundPlayer(farmInstance, existingEntity.x, existingEntity.y);
      const entityData = farmInstance.serializeEntities();
      socket.emit('worldState', {
        entities: entityData,
        world: {
          chunks: chunks,
          time: farmInstance.time,
          day: farmInstance.day,
          season: farmInstance.season
        }
      });
      
      // Broadcast updated entity to instance only
      io.to(farmInstance.id).emit('entityUpdate', existingEntity.serialize());
      
      console.log(`User hydrated: ${userName} (${userId}) in instance ${farmInstance.id}`);
    } else {
      // User doesn't exist (server restart), need to recreate
      socket.emit('hydrationError', 'User session expired. Please register again.');
    }
  });
  
  // Handle player registration
  socket.on('registerPlayer', (data) => {
    const playerName = data.name.trim();
    const userId = data.userId;
    
    // Validate name
    if (!playerName || playerName.length < 2) {
      socket.emit('registrationError', 'Name must be at least 2 characters');
      return;
    }
    
    // Get or create farm instance for this user
    const farmInstance = getOrCreateFarmInstance(userId);
    
    // Check for duplicate names within this instance
    const existingNames = Array.from(farmInstance.entities.values())
      .filter(e => e.type === 'player')
      .map(p => p.name);
    if (existingNames.includes(playerName)) {
      socket.emit('registrationError', 'Name already taken');
      return;
    }
    
    // Create new player entity
    const player = EntityFactory.createPlayer(0, 0, playerName, socket.id);
    player.userId = userId; // Store persistent user ID
    player.instanceId = farmInstance.id; // Assign instance ID
    
    // Add player to the farm instance
    farmInstance.addEntity(player);
    
    // Join socket to instance room
    socket.join(farmInstance.id);
    
    // Save socket to instance mapping for direct lookups
    socketToInstance.set(socket.id, farmInstance.id);
    
    console.log(`Player ${playerName} added to instance ${farmInstance.id}`);
    console.log(`Instance ${farmInstance.id} now has ${farmInstance.entities.size} entities`);
    
    // Assign land to player
    const landAssignment = assignLandToPlayer(player);
    if (landAssignment) {
      player.assignLand(landAssignment.landId, landAssignment.landX, landAssignment.landY);
      
      // Position player on a specific terrain tile (grid-aligned)
      const centerX = landAssignment.landX + Math.floor(player.landWidth / 2);
      const centerY = landAssignment.landY + Math.floor(player.landHeight / 2);
      player.x = centerX;
      player.y = centerY;
      
      console.log(`Player positioned on terrain tile: (${centerX}, ${centerY})`);
    }
    
    // Send success response
    socket.emit('registrationSuccess', {
      ...player.serialize(),
      userId: userId
    });
    
    // Send terrain data to client
    const landData = lands.get(landAssignment.landId);
    if (landData && landData.terrain) {
      socket.emit('terrainData', {
        landId: landAssignment.landId,
        terrain: landData.terrain
      });
    }
    
    // Send initial world state
    const chunks = getChunksAroundPlayer(farmInstance, player.x, player.y);
    const entityData = farmInstance.serializeEntities();
    socket.emit('worldState', {
      entities: entityData,
      world: {
        chunks: chunks,
        time: farmInstance.time,
        day: farmInstance.day,
        season: farmInstance.season
      }
    });
    
    // Broadcast new entity to instance only
    io.to(farmInstance.id).emit('entityUpdate', player.serialize());
    
    console.log(`Player registered: ${player.name} (${userId}) with land ${landAssignment?.landId || 'none'}`);
  });
  
  // Handle player movement (only after registration)
  socket.on('move', (direction) => {
    console.log('Server received move:', direction, 'from socket:', socket.id);
    
    // Find instance and player
    const result = findInstanceBySocketId(socket.id);
    if (!result || !result.player || result.player.type !== 'player') {
      console.log('Movement blocked - no player or wrong type');
      return;
    }
    
    const { instance, player } = result;
    console.log(`Movement in instance ${instance.id} for player ${player.name}`);
    
    const oldX = player.x;
    const oldY = player.y;
    player.move(direction);
    console.log('Player moved from:', oldX, oldY, 'to:', player.x, player.y, 'facing:', player.facing);
    
    // Broadcast movement only to players in the same instance
    io.to(instance.id).emit('moveUpdate', {
      id: player.id, // Use entity's persistent ID
      x: player.x,
      y: player.y,
      facing: player.facing
    });
    
  // Handle tool use (only after registration)
  socket.on('useTool', (tool) => {
    const result = findInstanceBySocketId(socket.id);
    if (!result || !result.player || result.player.type !== 'player') return;
    
    const { instance, player } = result;
    
    const toolResult = player.useTool(tool, { getTile: (x, y) => getTile(instance, x, y), world: { time: instance.time, day: instance.day, season: instance.season } });
    if (toolResult) {
      if (toolResult.type === 'tileUpdate') {
        io.to(instance.id).emit('tileUpdate', toolResult.tile);
      }
      
      if (toolResult.inventory) {
        io.to(instance.id).emit('inventoryUpdate', {
          id: player.id,
          inventory: toolResult.inventory
        });
      }
    }
  });
  
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    
    // Use direct lookup to find instance
    const instanceId = socketToInstance.get(socket.id);
    if (!instanceId) {
      console.log('No instance found for socket:', socket.id);
      return;
    }
    
    const instance = gameState.instances.get(instanceId);
    if (!instance) {
      console.log('Instance not found:', instanceId);
      return;
    }
    
    // Find player in instance
    const player = Array.from(instance.entities.values())
      .find(e => e.type === 'player' && e.socketId === socket.id);
    
    if (player) {
      // Remove entity from instance
      instance.removeEntity(player.id);
      
      // Emit entityRemove only to that instance room
      io.to(instanceId).emit('entityRemove', player.id);
      
      console.log(`Player ${player.name} removed from instance ${instanceId}`);
      console.log(`Instance ${instanceId} now has ${instance.entities.size} entities`);
    }
    
    // Clean up socket-to-instance mapping
    socketToInstance.delete(socket.id);
  });
});
});

// Start game time loop
setInterval(updateGameTime, 1000);

// Start server
server.listen(PORT, () => {
  console.log(`Harvest Moon Multiplayer server running on port ${PORT}`);
});
