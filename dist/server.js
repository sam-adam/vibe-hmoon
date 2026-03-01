"use strict";
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
// Entity classes
class Entity {
    constructor(x, y, type) {
        this.id = this.generateId();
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
    }
    generateId() {
        // Override to use socket ID instead of random ID
        return this.socketId;
    }
    move(direction) {
        let newX = this.x;
        let newY = this.y;
        switch (direction) {
            case 'up':
                newY--;
                break;
            case 'down':
                newY++;
                break;
            case 'left':
                newX--;
                break;
            case 'right':
                newX++;
                break;
        }
        this.facing = direction;
        this.moveTo(newX, newY);
    }
    useTool(tool, context) {
        let targetX = this.x;
        let targetY = this.y;
        // Get tile in front of player
        switch (this.facing) {
            case 'up':
                targetY--;
                break;
            case 'down':
                targetY++;
                break;
            case 'left':
                targetX--;
                break;
            case 'right':
                targetX++;
                break;
        }
        const tile = context.getTile(targetX, targetY);
        if (!tile)
            return;
        switch (tool) {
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
            inventory: this.inventory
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
        const distFromOrigin = Math.sqrt(Math.pow(newX - this.originX, 2) +
            Math.pow(newY - this.originY, 2));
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
        return new Player(x, y, name, socketId);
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
const LAND_SIZE = 8;
function generateLandId() {
    return 'land_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}
function assignLandToPlayer(player) {
    // Find an unassigned land near player spawn
    const availableLands = Array.from(lands.entries())
        .filter(([id, land]) => !land.assignedTo)
        .map(([id, land]) => ({ id, ...land }));
    if (availableLands.length === 0) {
        // Generate new land
        const landId = generateLandId();
        const landX = Math.floor(Math.random() * 20) - 10;
        const landY = Math.floor(Math.random() * 20) - 10;
        lands.set(landId, {
            x: landX,
            y: landY,
            width: LAND_SIZE,
            height: LAND_SIZE,
            assignedTo: player.id
        });
        return { landId, landX, landY };
    }
    // Find nearest unassigned land
    const nearestLand = availableLands.reduce((nearest, current) => {
        const dist = Math.sqrt(Math.pow(current.x - player.x, 2) +
            Math.pow(current.y - player.y, 2));
        const nearestDist = Math.sqrt(Math.pow(nearest.x - player.x, 2) +
            Math.pow(nearest.y - player.y, 2));
        return dist < nearestDist ? current : nearest;
    }, null);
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
    entities: new Map(), // id -> entity
    world: {
        chunks: new Map(), // chunkKey -> chunk data
        time: 0,
        season: 'spring',
        day: 1
    }
};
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
            const worldY = startY + y;
            // Generate terrain based on noise/simple pattern
            let tileType = 'grass';
            // Create some variation
            const noise = Math.sin(worldX * 0.1) * Math.cos(worldY * 0.1);
            if (noise > 0.3) {
                tileType = 'forest';
            }
            else if (noise < -0.3) {
                tileType = 'stone';
            }
            chunk.tiles.push({
                x: worldX,
                y: worldY,
                type: tileType,
                tilled: false,
                planted: false,
                crop: null,
                growth: 0,
                watered: false
            });
        }
    }
    return chunk;
}
// Get or generate chunk
function getChunk(chunkX, chunkY) {
    const key = getChunkKey(chunkX, chunkY);
    if (!gameState.world.chunks.has(key)) {
        gameState.world.chunks.set(key, generateChunk(chunkX, chunkY));
    }
    return gameState.world.chunks.get(key);
}
// Get tile at world coordinates
function getTile(x, y) {
    const chunkX = Math.floor(x / CHUNK_SIZE);
    const chunkY = Math.floor(y / CHUNK_SIZE);
    const chunk = getChunk(chunkX, chunkY);
    const localX = x - (chunkX * CHUNK_SIZE);
    const localY = y - (chunkY * CHUNK_SIZE);
    return chunk.tiles.find(tile => tile.x === x && tile.y === y);
}
// Get chunks around player for rendering
function getChunksAroundPlayer(playerX, playerY) {
    const centerChunkX = Math.floor(playerX / CHUNK_SIZE);
    const centerChunkY = Math.floor(playerY / CHUNK_SIZE);
    const chunks = [];
    for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx++) {
        for (let dy = -RENDER_DISTANCE; dy <= RENDER_DISTANCE; dy++) {
            const chunk = getChunk(centerChunkX + dx, centerChunkY + dy);
            chunks.push(chunk);
        }
    }
    return chunks;
}
// Update game time
function updateGameTime() {
    gameState.world.time++;
    // Every 100 time units = 1 day
    if (gameState.world.time % 100 === 0) {
        gameState.world.day++;
        // Reset watered status for new day
        gameState.world.chunks.forEach(chunk => {
            chunk.tiles.forEach(tile => {
                if (tile.watered) {
                    tile.watered = false;
                    if (tile.planted && tile.growth < 100) {
                        tile.growth = Math.min(100, tile.growth + 20);
                    }
                }
            });
        });
        // Broadcast time update
        io.emit('timeUpdate', {
            time: gameState.world.time,
            day: gameState.world.day,
            season: gameState.world.season
        });
    }
}
// Socket.io connection handling
io.on('connection', (socket) => {
    console.log('User connected:', socket.id);
    // Handle user hydration (returning users)
    socket.on('hydrateUser', (data) => {
        const { userId, userName } = data;
        // Check if user exists in our entities (server restart check)
        const existingEntity = Array.from(gameState.entities.values())
            .find(e => e.type === 'player' && e.userId === userId);
        if (existingEntity) {
            // User exists, update socket connection
            existingEntity.socketId = socket.id;
            gameState.entities.set(socket.id, existingEntity);
            // Send success response
            socket.emit('hydrationSuccess', existingEntity);
            // Send current world state
            const chunks = getChunksAroundPlayer(existingEntity.x, existingEntity.y);
            const entityData = Array.from(gameState.entities.values()).map(e => e.serialize());
            socket.emit('worldState', {
                entities: entityData,
                world: {
                    chunks: chunks,
                    time: gameState.world.time,
                    day: gameState.world.day,
                    season: gameState.world.season
                }
            });
            // Broadcast updated entity to others
            socket.broadcast.emit('entityUpdate', existingEntity.serialize());
            console.log(`User hydrated: ${userName} (${userId})`);
        }
        else {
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
        // Check for duplicate names
        const existingNames = Array.from(gameState.entities.values())
            .filter(e => e.type === 'player')
            .map(p => p.name);
        if (existingNames.includes(playerName)) {
            socket.emit('registrationError', 'Name already taken');
            return;
        }
        // Create new player entity
        const player = EntityFactory.createPlayer(0, 0, playerName, socket.id);
        player.userId = userId; // Store persistent user ID
        gameState.entities.set(player.id, player);
        // Assign land to player
        const landAssignment = assignLandToPlayer(player);
        if (landAssignment) {
            player.assignLand(landAssignment.landId, landAssignment.landX, landAssignment.landY);
        }
        // Send success response
        socket.emit('registrationSuccess', {
            ...player.serialize(),
            userId: userId
        });
        // Send initial world state
        const chunks = getChunksAroundPlayer(player.x, player.y);
        const entityData = Array.from(gameState.entities.values()).map(e => e.serialize());
        socket.emit('worldState', {
            entities: entityData,
            world: {
                chunks: chunks,
                time: gameState.world.time,
                day: gameState.world.day,
                season: gameState.world.season
            }
        });
        // Broadcast new entity to others
        socket.broadcast.emit('entityUpdate', player.serialize());
        console.log(`Player registered: ${player.name} (${userId}) with land ${landAssignment?.landId || 'none'}`);
    });
    // Handle player movement (only after registration)
    socket.on('move', (direction) => {
        console.log('Server received move:', direction, 'from socket:', socket.id);
        const player = gameState.entities.get(socket.id);
        if (!player || player.type !== 'player') {
            console.log('Movement blocked - no player or wrong type');
            return;
        }
        const oldX = player.x;
        const oldY = player.y;
        player.move(direction);
        console.log('Player moved from:', oldX, oldY, 'to:', player.x, player.y, 'facing:', player.facing);
        // Broadcast movement to all players
        io.emit('moveUpdate', {
            id: player.id, // Use entity's persistent ID
            x: player.x,
            y: player.y,
            facing: player.facing
        });
    });
    // Handle tool use (only after registration)
    socket.on('useTool', (tool) => {
        const player = gameState.entities.get(socket.id);
        if (!player || player.type !== 'player')
            return;
        const result = player.useTool(tool, { getTile, world });
        if (result) {
            if (result.type === 'tileUpdate') {
                io.emit('tileUpdate', result.tile);
            }
            if (result.inventory) {
                io.emit('inventoryUpdate', {
                    id: socket.id,
                    inventory: result.inventory
                });
            }
            // Update player entity
            io.emit('entityUpdate', player.serialize());
        }
    });
    // Handle disconnection
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        gameState.entities.delete(socket.id);
        io.emit('entityRemove', socket.id);
    });
});
// Start game time loop
setInterval(updateGameTime, 1000);
// Start server
server.listen(PORT, () => {
    console.log(`Harvest Moon Multiplayer server running on port ${PORT}`);
});
//# sourceMappingURL=server.js.map