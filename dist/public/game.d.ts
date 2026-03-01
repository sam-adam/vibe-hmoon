declare class HarvestMoonGame {
    constructor();
    init(): void;
    checkExistingUser(): void;
    setupRegistrationForm(): void;
    updateEntities(entityDataList: any): void;
    updateEntitiesLoop(deltaTime: any): void;
    showGameScreen(): void;
    showRegistrationError(message: any): void;
    setupSocketListeners(): void;
    setupEventListeners(): void;
    setupMovementButtons(): void;
    setupToolButtons(): void;
    selectTool(tool: any): void;
    updatePlayerPosition(): void;
    updateInventory(): void;
    render(): void;
    drawPlayer(player: any, x: any, y: any): void;
    drawAnimal(animal: any, x: any, y: any): void;
    drawItem(item: any, x: any, y: any): void;
    drawDefaultEntity(entity: any, x: any, y: any): void;
    resizeCanvas(): void;
    setupResizeHandler(): void;
}
//# sourceMappingURL=game.d.ts.map