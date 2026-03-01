class HarvestMoonGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.socket = io();
        
        this.tileSize = 32;
        this.chunks = new Map(); // Local chunk storage
        this.cameraX = 0;
        this.cameraY = 0;
        
        // Entity system
        this.entities = new Map(); // id -> entity
        this.world = null;
        
        this.player = null;
        this.currentTool = 'hoe';
        this.isRegistered = false;
        
        // User session management
        this.userId = null;
        this.userName = null;
        
        // Set canvas size to window size
        this.resizeCanvas();
        
        this.colors = {
            grass: '#90EE90',
            forest: '#228B22',
            stone: '#808080',
            water: '#4682B4',
            sand: '#F4A460',
            tilled: '#8B4513',
            watered: '#654321',
            planted: '#32CD32',
            grown: '#FFD700',
            player: '#FF6B6B',
            otherPlayer: '#4ECDC4',
            animal: '#8B4513',
            item: '#FFD700',
            land: '#A0522D',
            landBorder: '#8B4513'
        };
        
        // Store terrain data for land rendering
        this.terrain = null;
        
        this.init();
    }
    
    init() {
        this.checkExistingUser();
        this.setupSocketListeners();
        this.setupEventListeners();
        this.setupToolButtons();
        this.setupResizeHandler();
    }
    
    checkExistingUser() {
        // Check if user already exists in local storage
        const storedUserId = localStorage.getItem('harvestMoon_userId');
        const storedUserName = localStorage.getItem('harvestMoon_userName');
        
        if (storedUserId && storedUserName) {
            // User exists, try to hydrate with server
            this.userId = storedUserId;
            this.userName = storedUserName;
            
            // Show loading state
            const registrationScreen = document.getElementById('registration-screen');
            registrationScreen.innerHTML = `
                <div class="registration-form">
                    <h1>🌾 Harvest Moon 🌾</h1>
                    <div style="color: #666; font-size: 18px; margin-bottom: 20px;">
                        Welcome back, <strong>${storedUserName}</strong>!<br>
                        Reconnecting to the farm...
                    </div>
                    <div class="loading-spinner" style="
                        border: 4px solid #f3f3f;
                        border-top: 4px solid #4CAF50;
                        border-radius: 50%;
                        width: 40px;
                        height: 40px;
                        animation: spin 1s linear infinite;
                        margin: 20px auto;
                    "></div>
                </div>
            `;
            
            // Ask server to hydrate user
            this.socket.emit('hydrateUser', { userId: storedUserId, userName: storedUserName });
        } else {
            // No existing user, show registration form
            this.setupRegistrationForm();
        }
    }
    
    setupRegistrationForm() {
        const registrationScreen = document.getElementById('registration-screen');
        registrationScreen.innerHTML = `
            <div class="registration-form">
                <h1>🌾 Harvest Moon 🌾</h1>
                <form id="registration-form">
                    <div class="form-group">
                        <label for="player-name">Your Name:</label>
                        <input type="text" id="player-name" name="playerName" required 
                               placeholder="Enter your farmer name" maxlength="20">
                    </div>
                    <button type="submit" class="register-btn" id="register-btn">
                        Start Farming
                    </button>
                    <div id="error-message" class="error-message"></div>
                </form>
            </div>
        `;
        
        const form = document.getElementById('registration-form');
        const nameInput = document.getElementById('player-name');
        const submitBtn = document.getElementById('register-btn');
        const errorMsg = document.getElementById('error-message');
        
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            
            const playerName = nameInput.value.trim();
            
            if (!playerName) {
                errorMsg.textContent = 'Please enter a name';
                return;
            }
            
            if (playerName.length < 2) {
                errorMsg.textContent = 'Name must be at least 2 characters';
                return;
            }
            
            // Disable button and show loading
            submitBtn.disabled = true;
            submitBtn.textContent = 'Joining...';
            errorMsg.textContent = '';
            
            // Generate unique ID
            const userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            
            // Send registration to server
            this.socket.emit('registerPlayer', { name: playerName, userId });
        });
        
        // Focus on name input
        nameInput.focus();
    }
    
    updateEntities(entityDataList) {
        this.entities.clear();
        entityDataList.forEach(entityData => {
            const entity = EntityFactory.createEntity(entityData.type, entityData);
            this.entities.set(entity.id, entity);
            
            // Set player reference if this is our player
            if (entity.type === 'player' && entity.socketId === this.socket.id) {
                this.player = entity;
                document.getElementById('playerName').textContent = entity.name;
                this.updatePlayerPosition();
            }
        });
    }
    
    updateEntitiesLoop(deltaTime) {
        // Update all entities (for AI, animations, etc.)
        this.entities.forEach(entity => {
            if (entity.update) {
                entity.update(deltaTime);
            }
        });
    }
    
    showGameScreen() {
        document.getElementById('registration-screen').style.display = 'none';
        document.getElementById('game-screen').style.display = 'block';
        this.isRegistered = true;
        
        // Update player info if player exists
        if (this.player) {
            document.getElementById('playerName').textContent = this.player.name;
            this.updatePlayerPosition();
        }
        
        // Set canvas size after showing game screen
        this.resizeCanvas();
    }
    
    showRegistrationError(message) {
        const submitBtn = document.getElementById('register-btn');
        const errorMsg = document.getElementById('error-message');
        
        submitBtn.disabled = false;
        submitBtn.textContent = 'Start Farming';
        errorMsg.textContent = message;
    }
    
    setupSocketListeners() {
        this.socket.on('registrationSuccess', (data) => {
            // Store user data in local storage
            localStorage.setItem('harvestMoon_userId', data.userId);
            localStorage.setItem('harvestMoon_userName', data.name);
            
            this.userId = data.userId;
            this.userName = data.name;
            
            // Create player entity immediately from registration data
            const player = EntityFactory.createEntity('player', data);
            this.entities.set(player.id, player);
            this.player = player;
            
            console.log('Player entity created from registration:', player);
            
            this.showGameScreen();
        });
        
        this.socket.on('registrationError', (message) => {
            this.showRegistrationError(message);
        });
        
        this.socket.on('hydrationSuccess', (data) => {
            // Successfully hydrated, show game screen
            this.showGameScreen();
        });
        
        this.socket.on('hydrationError', (message) => {
            // Clear invalid user data and show registration
            localStorage.removeItem('harvestMoon_userId');
            localStorage.removeItem('harvestMoon_userName');
            this.userId = null;
            this.userName = null;
            this.showRegistrationError('Session expired. Please register again.');
        });
        
        this.socket.on('worldState', (state) => {
            console.log('worldState received:', state);
            this.world = state.world;
            console.log('World set:', this.world);
            this.updateEntities(state.entities);
            console.log('Entities updated:', this.entities.size);
            this.render();
        });
        
        this.socket.on('entityUpdate', (entityData) => {
            const entity = EntityFactory.createEntity(entityData.type, entityData);
            this.entities.set(entity.id, entity);
            this.render();
        });
        
        this.socket.on('entityRemove', (entityId) => {
            this.entities.delete(entityId);
            this.render();
        });
        
        this.socket.on('moveUpdate', (data) => {
            console.log('moveUpdate received:', data);
            console.log('Available entities:', Array.from(this.entities.keys()));
            const entity = this.entities.get(data.id);
            console.log('Found entity:', entity, 'type:', entity?.type, 'id match:', data.id);
            if (entity && entity.type === 'player') {
                console.log('Updating entity position:', entity.id, 'from:', entity.x, entity.y, 'to:', data.x, data.y);
                entity.moveTo(data.x, data.y);
                entity.facing = data.facing;
                
                // Update main player reference if this is the current player
                if (this.player && entity.id === this.player.id) {
                    this.player.x = data.x;
                    this.player.y = data.y;
                    this.player.facing = data.facing;
                    console.log('Updated main player position:', this.player.x, this.player.y);
                    this.updatePlayerPosition();
                }
            }
            this.render();
        });
        
        this.socket.on('tileUpdate', (tile) => {
            // Update tile in world chunks
            this.chunks.forEach(chunk => {
                const tileIndex = chunk.tiles.findIndex(
                    t => t.x === tile.x && t.y === tile.y
                );
                if (tileIndex !== -1) {
                    chunk.tiles[tileIndex] = tile;
                }
            });
            this.render();
        });
        
        this.socket.on('timeUpdate', (data) => {
            if (this.isRegistered) {
                document.getElementById('worldDay').textContent = `Day: ${data.day}`;
                document.getElementById('worldSeason').textContent = `Season: ${data.season}`;
                document.getElementById('worldTime').textContent = `Time: ${data.time}`;
            }
        });
        
        this.socket.on('inventoryUpdate', (data) => {
            if (this.player && data.id === this.player.id) {
                this.player.inventory = data.inventory;
                this.updateInventory();
            }
        });
        
        this.socket.on('terrainData', (data) => {
            console.log('Terrain data received:', data);
            this.terrain = data.terrain;
        });
    }
    
    setupEventListeners() {
        // Unified movement handler
        this.handleMovement = (direction) => {
            console.log('handleMovement called:', direction, 'player:', this.player, 'registered:', this.isRegistered);
            if (!this.player || !this.isRegistered) {
                console.log('Movement blocked - no player or not registered');
                return;
            }
            console.log('Emitting move event:', direction);
            this.socket.emit('move', direction);
        };
        
        // Keyboard controls
        document.addEventListener('keydown', (e) => {
            console.log('Key pressed:', e.key, 'player:', this.player, 'registered:', this.isRegistered);
            if (!this.player || !this.isRegistered) {
                console.log('Keyboard input blocked - no player or not registered');
                return;
            }
            
            switch(e.key.toLowerCase()) {
                case 'arrowup':
                case 'w':
                    e.preventDefault();
                    this.handleMovement('up');
                    break;
                case 'arrowdown':
                case 's':
                    e.preventDefault();
                    this.handleMovement('down');
                    break;
                case 'arrowleft':
                case 'a':
                    e.preventDefault();
                    this.handleMovement('left');
                    break;
                case 'arrowright':
                case 'd':
                    e.preventDefault();
                    this.handleMovement('right');
                    break;
                case ' ':
                    e.preventDefault();
                    this.socket.emit('useTool', this.currentTool);
                    break;
                case '1':
                    this.selectTool('hoe');
                    break;
                case '2':
                    this.selectTool('watering_can');
                    break;
                case '3':
                    this.selectTool('seeds');
                    break;
                case '4':
                    this.selectTool('scythe');
                    break;
            }
        });
        
        // Touch/Click controls
        this.setupMovementButtons();
    }
    
    setupMovementButtons() {
        const btnUp = document.getElementById('btn-up');
        const btnDown = document.getElementById('btn-down');
        const btnLeft = document.getElementById('btn-left');
        const btnRight = document.getElementById('btn-right');
        
        // Button press handlers
        const handleButtonPress = (direction) => {
            this.handleMovement(direction);
        };
        
        // Mouse/touch events for buttons
        [btnUp, btnDown, btnLeft, btnRight].forEach(btn => {
            // Mouse events
            btn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                const direction = btn.id.replace('btn-', '').toLowerCase();
                handleButtonPress(direction);
            });
            
            btn.addEventListener('mouseup', () => {
                // Stop any continuous movement if needed
            });
            
            // Touch events
            btn.addEventListener('touchstart', (e) => {
                e.preventDefault();
                const direction = btn.id.replace('btn-', '').toLowerCase();
                handleButtonPress(direction);
            }, { passive: false });
            
            btn.addEventListener('touchend', (e) => {
                e.preventDefault();
                // Stop any continuous movement if needed
            }, { passive: false });
        });
        
        // Prevent context menu on long press
        document.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });
    }
    
    setupToolButtons() {
        const toolButtons = document.querySelectorAll('.tool-btn');
        toolButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this.isRegistered) return;
                const tool = btn.dataset.tool;
                this.selectTool(tool);
            });
        });
    }
    
    selectTool(tool) {
        this.currentTool = tool;
        
        // Update button states
        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tool="${tool}"]`).classList.add('active');
    }
    
    updatePlayerPosition() {
        if (this.player && this.isRegistered) {
            document.getElementById('playerPos').textContent = 
                `Position: (${this.player.x}, ${this.player.y})`;
            document.getElementById('coordinates').textContent = 
                `World: (${Math.floor(this.player.x)}, ${Math.floor(this.player.y)})`;
        }
    }
    
    updateInventory() {
        if (this.player && this.isRegistered) {
            const inventoryDiv = document.getElementById('inventory');
            if (this.player.inventory.length === 0) {
                inventoryDiv.textContent = 'Empty';
            } else {
                const itemCounts = {};
                this.player.inventory.forEach(item => {
                    itemCounts[item] = (itemCounts[item] || 0) + 1;
                });
                inventoryDiv.innerHTML = Object.entries(itemCounts)
                    .map(([item, count]) => `${item}: ${count}`)
                    .join('<br>');
            }
        }
    }
    
    render() {
        console.log('render called - world:', !!this.world, 'player:', !!this.player, 'registered:', this.isRegistered);
        console.log('Chunks count:', this.chunks.size, 'Player pos:', this.player?.x, this.player?.y);
        if (!this.world || !this.player || !this.isRegistered) {
            console.log('Render blocked - missing world, player, or not registered');
            return;
        }
        
        // Clear canvas
        this.ctx.fillStyle = '#87CEEB';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Update camera to follow player
        this.cameraX = this.player.x * this.tileSize - this.canvas.width / 2;
        this.cameraY = this.player.y * this.tileSize - this.canvas.height / 2;
        console.log('Camera set to:', this.cameraX, this.cameraY);
        
        // Render chunks
        this.chunks.forEach(chunk => {
            chunk.tiles.forEach(tile => {
                const x = tile.x * this.tileSize - this.cameraX;
                const y = tile.y * this.tileSize - this.cameraY;
                
                // Skip tiles outside viewport
                if (x + this.tileSize < 0 || x > this.canvas.width ||
                    y + this.tileSize < 0 || y > this.canvas.height) {
                    return;
                }
                
                // Draw tile base
                if (tile.tilled) {
                    this.ctx.fillStyle = tile.watered ? this.colors.watered : this.colors.tilled;
                } else {
                    this.ctx.fillStyle = this.colors[tile.type] || this.colors.grass;
                }
                this.ctx.fillRect(x, y, this.tileSize, this.tileSize);
                
                // Draw crop if planted
                if (tile.planted) {
                    if (tile.growth >= 100) {
                        // Grown crop
                        this.ctx.fillStyle = this.colors.grown;
                        this.ctx.fillRect(x + 8, y + 8, 16, 16);
                    } else {
                        // Growing crop
                        this.ctx.fillStyle = this.colors.planted;
                        const size = 8 + (tile.growth / 100) * 8;
                        this.ctx.fillRect(x + 16 - size/2, y + 16 - size/2, size, size);
                    }
                }
                
                // Draw tile border
                this.ctx.strokeStyle = '#333';
                this.ctx.strokeRect(x, y, this.tileSize, this.tileSize);
            });
        });
        
        // Render land plots (before entities so they appear in background)
        this.renderLands();
        
        // Render entities
        this.entities.forEach(entity => {
            let x, y;
            
            if (entity.id === this.player.id) {
                // Always draw main player at screen center
                x = this.canvas.width / 2 - this.tileSize / 2;
                y = this.canvas.height / 2 - this.tileSize / 2;
            } else {
                // Draw other entities relative to camera
                x = entity.x * this.tileSize - this.cameraX;
                y = entity.y * this.tileSize - this.cameraY;
                
                // Skip entities outside viewport
                if (x + this.tileSize < 0 || x > this.canvas.width ||
                    y + this.tileSize < 0 || y > this.canvas.height) {
                    return;
                }
            }
            
            // Draw entity based on type
            switch(entity.type) {
                case 'player':
                    this.drawPlayer(entity, x, y);
                    break;
                case 'animal':
                    this.drawAnimal(entity, x, y);
                    break;
                case 'item':
                    this.drawItem(entity, x, y);
                    break;
                default:
                    this.drawDefaultEntity(entity, x, y);
            }
        });
        
        // Draw coordinates
        this.ctx.fillStyle = '#000';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'left';
        this.ctx.fillText(`World: (${Math.floor(this.player.x)}, ${Math.floor(this.player.y)})`, 10, 20);
    }
    
    drawPlayer(player, x, y) {
        // Draw player centered on terrain tile
        this.ctx.fillStyle = player.id === this.player?.id ? 
            this.colors.player : this.colors.otherPlayer;
        
        // Center player on the tile (32x32 tile, player is 24x24)
        const playerSize = 24;
        const offset = (this.tileSize - playerSize) / 2;
        this.ctx.fillRect(x + offset, y + offset, playerSize, playerSize);
        
        // Draw facing direction indicator (centered on player)
        this.ctx.fillStyle = '#000';
        const centerX = x + this.tileSize / 2;
        const centerY = y + this.tileSize / 2;
        let indicatorX = centerX;
        let indicatorY = centerY;
        
        switch(player.facing) {
            case 'up': indicatorY -= 8; break;
            case 'down': indicatorY += 8; break;
            case 'left': indicatorX -= 8; break;
            case 'right': indicatorX += 8; break;
        }
        
        this.ctx.fillRect(indicatorX - 2, indicatorY - 2, 4, 4);
        
        // Draw player name
        this.ctx.fillStyle = '#000';
        this.ctx.font = '10px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(player.name, x + 16, y - 2);
    }
    
    drawAnimal(animal, x, y) {
        // Draw animal as simple circle
        this.ctx.fillStyle = this.colors.animal;
        this.ctx.beginPath();
        this.ctx.arc(x + 16, y + 16, 8, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Draw animal type
        this.ctx.fillStyle = '#000';
        this.ctx.font = '8px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(animal.animalType[0].toUpperCase(), x + 16, y + 20);
    }
    
    drawItem(item, x, y) {
        // Draw item as small square
        this.ctx.fillStyle = this.colors.item;
        this.ctx.fillRect(x + 12, y + 12, 8, 8);
        
        // Draw item type
        this.ctx.fillStyle = '#000';
        this.ctx.font = '6px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(item.itemType[0].toUpperCase(), x + 16, y + 18);
    }
    
    drawDefaultEntity(entity, x, y) {
        // Default entity rendering
        this.ctx.fillStyle = '#FF00FF';
        this.ctx.fillRect(x + 8, y + 8, 16, 16);
        
        this.ctx.fillStyle = '#000';
        this.ctx.font = '8px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(entity.type[0].toUpperCase(), x + 16, y + 18);
    }
    
    renderLands() {
        if (!this.player || !this.player.landId || !this.terrain) return;
        
        const landLeft = this.player.landX;
        const landTop = this.player.landY;
        const landRight = this.player.landX + this.player.landWidth - 1;
        const landBottom = this.player.landY + this.player.landHeight - 1;
        
        // Convert land coordinates to screen space
        const screenLeft = landLeft * this.tileSize - this.cameraX;
        const screenTop = landTop * this.tileSize - this.cameraY;
        const screenRight = landRight * this.tileSize - this.cameraX;
        const screenBottom = landBottom * this.tileSize - this.cameraY;
        
        // Draw terrain tiles
        for (let y = 0; y < this.player.landHeight; y++) {
            for (let x = 0; x < this.player.landWidth; x++) {
                const terrainType = this.terrain[y] && this.terrain[y][x];
                if (terrainType) {
                    this.ctx.fillStyle = this.colors[terrainType] || this.colors.grass;
                    this.ctx.fillRect(
                        screenLeft + x * this.tileSize,
                        screenTop + y * this.tileSize,
                        this.tileSize,
                        this.tileSize
                    );
                }
            }
        }
        
        // Draw land border
        this.ctx.strokeStyle = this.colors.landBorder;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(screenLeft, screenTop, 
            (screenRight - screenLeft), 
            (screenBottom - screenTop)
        );
        
        // Draw land label
        this.ctx.fillStyle = '#000';
        this.ctx.font = '14px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(
            `Land ${this.player.landId}`,
            screenLeft + (screenRight - screenLeft) / 2,
            screenTop + 20
        );
    }
    
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        if (this.player) {
            this.render();
        }
    }
    
    setupResizeHandler() {
        window.addEventListener('resize', () => {
            this.resizeCanvas();
        });
    }
}

// Start the game when page loads
window.addEventListener('load', () => {
    new HarvestMoonGame();
});
