declare const express: any;
declare const http: any;
declare const socketIo: any;
declare const path: any;
declare const uuidv4: any;
declare class Entity {
    constructor(x: any, y: any, type: any);
    generateId(): string;
    update(deltaTime: any): void;
    moveTo(newX: any, newY: any): void;
    serialize(): {
        id: any;
        type: any;
        x: any;
        y: any;
        width: any;
        height: any;
        visible: any;
    };
}
declare class Player extends Entity {
    constructor(x: any, y: any, name: any, socketId: any);
    generateId(): any;
    move(direction: any): void;
    useTool(tool: any, context: any): {
        type: string;
        tile: any;
        inventory?: undefined;
    } | {
        type: string;
        tile: any;
        inventory: any;
    } | null | undefined;
    serialize(): {
        name: any;
        socketId: any;
        facing: any;
        tools: any;
        inventory: any;
        id: any;
        type: any;
        x: any;
        y: any;
        width: any;
        height: any;
        visible: any;
    };
}
declare class Animal extends Entity {
    constructor(x: any, y: any, animalType: any);
    update(deltaTime: any): void;
    randomMove(): void;
    serialize(): {
        animalType: any;
        health: any;
        happiness: any;
        id: any;
        type: any;
        x: any;
        y: any;
        width: any;
        height: any;
        visible: any;
    };
}
declare class EntityFactory {
    static createPlayer(x: any, y: any, name: any, socketId: any): Player;
    static createAnimal(x: any, y: any, animalType: any): Animal;
}
declare const app: any;
declare const server: any;
declare const io: any;
declare const PORT: string | number;
declare const lands: Map<any, any>;
declare const LAND_SIZE = 8;
declare function generateLandId(): string;
declare function assignLandToPlayer(player: any): {
    landId: any;
    landX: any;
    landY: any;
} | null;
declare const gameState: {
    entities: Map<any, any>;
    world: {
        chunks: Map<any, any>;
        time: number;
        season: string;
        day: number;
    };
};
declare const CHUNK_SIZE = 16;
declare const RENDER_DISTANCE = 2;
declare function getChunkKey(x: any, y: any): string;
declare function generateChunk(chunkX: any, chunkY: any): {
    x: any;
    y: any;
    tiles: never[];
};
declare function getChunk(chunkX: any, chunkY: any): any;
declare function getTile(x: any, y: any): any;
declare function getChunksAroundPlayer(playerX: any, playerY: any): any[];
declare function updateGameTime(): void;
//# sourceMappingURL=server.d.ts.map