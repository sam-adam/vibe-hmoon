declare class Entity {
    constructor(x: any, y: any, type: any);
    generateId(): string;
    update(deltaTime: any): void;
    canMoveTo(newX: any, newY: any, world: any): boolean;
    moveTo(newX: any, newY: any): void;
    getDistanceTo(other: any): number;
    serialize(): {
        id: any;
        type: any;
        x: any;
        y: any;
        width: any;
        height: any;
        visible: any;
    };
    static deserialize(data: any): Entity;
}
declare class Player extends Entity {
    constructor(x: any, y: any, name: any, socketId: any);
    generateId(): any;
    canMoveTo(newX: any, newY: any, world: any): boolean;
    move(direction: any): void;
    useTool(tool: any, world: any): {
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
        landId: any;
        landX: any;
        landY: any;
        id: any;
        type: any;
        x: any;
        y: any;
        width: any;
        height: any;
        visible: any;
    };
    static deserialize(data: any): Player;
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
    static deserialize(data: any): Animal;
}
declare class Item extends Entity {
    constructor(x: any, y: any, itemType: any, quantity?: number);
    canStackWith(other: any): any;
    addToStack(quantity: any): void;
    serialize(): {
        itemType: any;
        quantity: any;
        stackable: any;
        id: any;
        type: any;
        x: any;
        y: any;
        width: any;
        height: any;
        visible: any;
    };
    static deserialize(data: any): Item;
}
declare class EntityFactory {
    static createEntity(type: any, data: any): any;
    static createPlayer(x: any, y: any, name: any, socketId: any): Player;
    static createAnimal(x: any, y: any, animalType: any): Animal;
    static createItem(x: any, y: any, itemType: any, quantity: any): Item;
}
//# sourceMappingURL=entities.d.ts.map