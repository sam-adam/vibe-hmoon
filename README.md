# Harvest Moon Multiplayer

A Harvest Moon-inspired multiplayer farming game built with Node.js and WebSocket.

## Features

- **Multiplayer Support**: Real-time multiplayer with WebSocket
- **Farming Mechanics**: Plant, water, and harvest crops
- **Time System**: Day/night cycle with crop growth
- **Tool System**: Hoe, watering can, seeds, and scythe
- **Inventory System**: Collect and manage harvested crops
- **Isometric-style World**: Grid-based farming world

## Installation

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm start
```

For development with auto-restart:
```bash
npm run dev
```

3. Open your browser and navigate to `http://localhost:3000`

## How to Play

### Controls
- **Arrow Keys**: Move your character
- **Space**: Use current tool
- **Number Keys 1-4**: Select tools
  - 1: Hoe (till soil)
  - 2: Watering Can (water crops)
  - 3: Seeds (plant crops)
  - 4: Scythe (harvest mature crops)

### Farming Process
1. Use the **Hoe** to till grass tiles into farmable soil
2. Use **Seeds** to plant crops on tilled soil
3. Use the **Watering Can** to water planted seeds
4. Wait for crops to grow (watered crops grow faster)
5. Use the **Scythe** to harvest mature crops (golden color)
6. Harvested crops are added to your inventory

### Game Mechanics
- Each day, watered crops grow by 20%
- Crops need 100% growth to be harvestable
- The game world has a time system that advances automatically
- Multiple players can farm in the same world simultaneously

## Game World

- **World Size**: 20x15 tiles
- **Tile Types**: Grass, Tilled Soil, Watered Soil
- **Crop Stages**: Seed -> Growing -> Mature
- **Player Count**: Unlimited (within server limits)

## Technologies Used

- **Node.js**: Server runtime
- **Express.js**: Web server
- **Socket.io**: WebSocket for real-time multiplayer
- **HTML5 Canvas**: Game rendering
- **Vanilla JavaScript**: Game logic

## Project Structure

```
harvest-moon-multiplayer/
├── server.js          # Main server file with game logic
├── package.json       # Dependencies and scripts
├── public/
│   ├── index.html     # Main game interface
│   └── game.js        # Client-side game logic
└── README.md          # This file
```

## Future Enhancements

- More crop types with different growth times
- Weather system affecting crop growth
- Player customization
- Trading system between players
- Building construction
- Animal husbandry
- Save/load game state
- Multiple seasons with different crops
- Marketplace for selling crops

## Contributing

Feel free to submit issues and enhancement requests!
