// Entity System for Harvest Moon Game

// Base Entity class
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
    
    canMoveTo(newX, newY, world) {
        // Check boundaries and collisions
        return true; // Override in subclasses
    }
    
    moveTo(newX, newY) {
        this.x = newX;
        this.y = newY;
    }
    
    getDistanceTo(other) {
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        return Math.sqrt(dx * dx + dy * dy);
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
    
    static deserialize(data) {
        const entity = new Entity(data.x, data.y, data.type);
        entity.id = data.id;
        entity.width = data.width;
        entity.height = data.height;
        entity.visible = data.visible;
        return entity;
    }
}

// Player Entity
class Player extends Entity {
    constructor(x, y, name, socketId) {
        super(x, y, 'player');
        this.name = name;
        this.socketId = socketId;
        this.facing = 'down';
        this.tools = ['hoe', 'watering_can', 'seeds'];
        this.inventory = [];
        this.width = 1;
        this.height = 1;
        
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
    
    assignLand(landId, landX, landY) {
        this.landId = landId;
        this.landX = landX;
        this.landY = landY;
        console.log(`Player ${this.name} assigned land ${landId} at (${landX}, ${landY})`);
    }
    
    canMoveTo(newX, newY, world) {
        // Check if movement is within player's land
        if (!this.landId || !this.landX || !this.landY) return true;
        
        const landLeft = this.landX;
        const landRight = this.landX + this.landWidth - 1;
        const landTop = this.landY;
        const landBottom = this.landY + this.landHeight - 1;
        
        // Allow movement anywhere in open world, but restrict to land if assigned
        return !this.landId || 
               (newX >= landLeft && newX <= landRight && 
               newY >= landTop && newY <= landBottom);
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
    
    useTool(tool, world) {
        let targetX = this.x;
        let targetY = this.y;
        
        // Get tile in front of player
        switch(this.facing) {
            case 'up': targetY--; break;
            case 'down': targetY++; break;
            case 'left': targetX--; break;
            case 'right': targetX++; break;
        }
        
        const tile = world.getTile(targetX, targetY);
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
                    // Harvest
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
    
    assignLand(landId, landX, landY) {
        this.landId = landId;
        this.landX = landX;
        this.landY = landY;
        console.log(`Player ${this.name} assigned land ${landId} at (${landX}, ${landY})`);
    }
    
    static deserialize(data) {
        const player = new Player(data.x, data.y, data.name, data.socketId);
        // Use the existing ID from data, don't generate a new one
        player.id = data.id;
        player.facing = data.facing;
        player.tools = data.tools;
        player.inventory = data.inventory;
        player.landId = data.landId;
        player.landX = data.landX;
        player.landY = data.landY;
        return player;
    }
}

// Animal Entity
class Animal extends Entity {
    constructor(x, y, animalType) {
        super(x, y, 'animal');
        this.animalType = animalType;
        this.health = 100;
        this.happiness = 50;
        this.lastMoveTime = 0;
        this.moveInterval = 3000; // Move every 3 seconds
        this.moveRadius = 5;
        this.originX = x;
        this.originY = y;
    }
    
    update(deltaTime) {
        // Simple AI: random movement within radius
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
        
        // Stay within movement radius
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
    
    static deserialize(data) {
        const animal = new Animal(data.x, data.y, data.animalType);
        animal.id = data.id;
        animal.health = data.health;
        animal.happiness = data.happiness;
        return animal;
    }
}

// Item Entity
class Item extends Entity {
    constructor(x, y, itemType, quantity = 1) {
        super(x, y, 'item');
        this.itemType = itemType;
        this.quantity = quantity;
        this.stackable = true;
    }
    
    canStackWith(other) {
        return this.itemType === other.itemType && this.stackable;
    }
    
    addToStack(quantity) {
        this.quantity += quantity;
    }
    
    serialize() {
        return {
            ...super.serialize(),
            itemType: this.itemType,
            quantity: this.quantity,
            stackable: this.stackable
        };
    }
    
    static deserialize(data) {
        const item = new Item(data.x, data.y, data.itemType, data.quantity);
        item.id = data.id;
        item.stackable = data.stackable;
        return item;
    }
}

// Entity Factory
class EntityFactory {
    static createEntity(type, data) {
        switch(type) {
            case 'player':
                return Player.deserialize(data);
            case 'animal':
                return Animal.deserialize(data);
            case 'item':
                return Item.deserialize(data);
            default:
                return Entity.deserialize(data);
        }
    }
    
    static createPlayer(x, y, name, socketId) {
        return new Player(x, y, name, socketId);
    }
    
    static createAnimal(x, y, animalType) {
        return new Animal(x, y, animalType);
    }
    
    static createItem(x, y, itemType, quantity) {
        return new Item(x, y, itemType, quantity);
    }
}
