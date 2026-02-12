const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIO(server);

// 静态文件服务
app.use(express.static(path.join(__dirname)));

// 根路径返回index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// 游戏状态管理
const rooms = {};
const players = {};

// 单词验证函数
async function isValidWord(word) {
    try {
        const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
        return response.ok;
    } catch (error) {
        console.error('Error validating word:', error);
        return false;
    }
}

// 检查单词演化
function isWordEvolution(newWord, usedWords) {
    for (const usedWord of usedWords) {
        // 检查是否是单复数形式
        if (newWord === usedWord + 's' || newWord === usedWord + 'es' ||
            usedWord === newWord + 's' || usedWord === newWord + 'es') {
            return true;
        }
        
        // 检查是否是动词时态变化
        if (newWord === usedWord + 'ing' || newWord === usedWord + 'ed' ||
            usedWord === newWord + 'ing' || usedWord === newWord + 'ed') {
            return true;
        }
        
        // 检查是否是形容词比较级/最高级
        if (newWord === usedWord + 'er' || newWord === usedWord + 'est' ||
            usedWord === newWord + 'er' || usedWord === newWord + 'est') {
            return true;
        }
    }
    return false;
}

// Socket.io事件处理
io.on('connection', (socket) => {
    console.log('New connection:', socket.id);

    // 注册玩家
    socket.on('register', (data) => {
        players[socket.id] = {
            id: socket.id,
            name: data.name,
            status: 'online',
            room: null
        };
        
        // 广播在线玩家列表
        io.emit('playerList', Object.values(players).filter(p => p.status === 'online'));
        console.log(`${data.name} registered`);
    });

    // 创建房间
    socket.on('createRoom', (data) => {
        const roomId = Date.now().toString();
        const room = {
            id: roomId,
            name: data.name,
            players: [socket.id],
            host: socket.id,
            gameState: {
                usedWords: [],
                currentWord: null,
                scores: {},
                currentTurn: socket.id,
                playerErrors: {},
                maxErrors: 3,
                isActive: false
            }
        };
        
        rooms[roomId] = room;
        players[socket.id].room = roomId;
        players[socket.id].status = 'in-room';
        
        socket.join(roomId);
        socket.emit('roomCreated', { roomId, roomName: data.name });
        
        // 广播在线玩家列表
        io.emit('playerList', Object.values(players).filter(p => p.status === 'online' || p.status === 'in-room'));
        
        console.log(`${players[socket.id].name} created room ${data.name} (${roomId})`);
    });

    // 加入房间
    socket.on('joinRoom', (data) => {
        const room = rooms[data.roomId];
        if (room && room.players.length < 2) {
            room.players.push(socket.id);
            room.gameState.scores[socket.id] = 0;
            room.gameState.playerErrors[socket.id] = 0;
            
            players[socket.id].room = data.roomId;
            players[socket.id].status = 'in-room';
            
            socket.join(data.roomId);
            
            // 通知房间内所有玩家
            io.to(data.roomId).emit('playerJoined', {
                playerId: socket.id,
                playerName: players[socket.id].name
            });
            
            // 广播在线玩家列表
            io.emit('playerList', Object.values(players).filter(p => p.status === 'online' || p.status === 'in-room'));
            
            console.log(`${players[socket.id].name} joined room ${room.name} (${data.roomId})`);
        } else {
            socket.emit('error', { message: 'Room full or not found' });
        }
    });

    // 开始游戏
    socket.on('startGame', (data) => {
        const room = rooms[data.roomId];
        if (room && room.host === socket.id && room.players.length === 2) {
            room.gameState.isActive = true;
            room.gameState.currentTurn = room.players[Math.floor(Math.random() * 2)];
            
            // 通知房间内所有玩家游戏开始
            io.to(data.roomId).emit('gameStarted', {
                roomId: data.roomId,
                gameState: room.gameState,
                players: room.players.map(id => ({
                    id,
                    name: players[id].name
                }))
            });
            
            console.log(`Game started in room ${room.name} (${data.roomId})`);
        }
    });

    // 提交单词
    socket.on('submitWord', async (data) => {
        const room = rooms[data.roomId];
        if (!room || !room.gameState.isActive) return;
        
        // 检查是否是当前玩家的回合
        if (room.gameState.currentTurn !== socket.id) {
            socket.emit('error', { message: 'Not your turn' });
            return;
        }
        
        const word = data.word.toLowerCase().trim();
        const gameState = room.gameState;
        
        // 验证单词
        if (word === 'quit') {
            gameState.isActive = false;
            io.to(data.roomId).emit('gameEnded', {
                winner: room.players.find(id => id !== socket.id),
                gameState
            });
            return;
        }
        
        if (!/^[a-z]+$/.test(word)) {
            socket.emit('wordResult', { valid: false, message: 'Please enter only letters.' });
            gameState.playerErrors[socket.id]++;
            checkGameOver(room, socket.id);
            return;
        }
        
        if (word.length < 2) {
            socket.emit('wordResult', { valid: false, message: 'Words must be at least 2 letters long.' });
            gameState.playerErrors[socket.id]++;
            checkGameOver(room, socket.id);
            return;
        }
        
        if (gameState.usedWords.includes(word)) {
            socket.emit('wordResult', { valid: false, message: 'This word has already been used.' });
            gameState.playerErrors[socket.id]++;
            checkGameOver(room, socket.id);
            return;
        }
        
        if (gameState.usedWords.length > 0 && isWordEvolution(word, gameState.usedWords)) {
            socket.emit('wordResult', { valid: false, message: 'This word is a variation of a previously used word.' });
            gameState.playerErrors[socket.id]++;
            checkGameOver(room, socket.id);
            return;
        }
        
        const valid = await isValidWord(word);
        if (!valid) {
            socket.emit('wordResult', { valid: false, message: 'This is not a valid word.' });
            gameState.playerErrors[socket.id]++;
            checkGameOver(room, socket.id);
            return;
        }
        
        if (gameState.currentWord) {
            const lastLetter = gameState.currentWord[gameState.currentWord.length - 1];
            if (word[0] !== lastLetter) {
                socket.emit('wordResult', { valid: false, message: `The word must start with '${lastLetter}'.` });
                gameState.playerErrors[socket.id]++;
                checkGameOver(room, socket.id);
                return;
            }
        }
        
        // 单词有效，更新游戏状态
        gameState.usedWords.push(word);
        gameState.currentWord = word;
        gameState.scores[socket.id] = (gameState.scores[socket.id] || 0) + 1;
        gameState.playerErrors[socket.id] = 0;
        
        // 切换回合
        gameState.currentTurn = room.players.find(id => id !== socket.id);
        
        // 通知房间内所有玩家
        io.to(data.roomId).emit('wordResult', {
            valid: true,
            word,
            playerId: socket.id,
            playerName: players[socket.id].name,
            gameState
        });
        
        console.log(`${players[socket.id].name} submitted word: ${word}`);
    });

    // 离开房间
    socket.on('leaveRoom', (data) => {
        const room = rooms[data.roomId];
        if (room) {
            room.players = room.players.filter(id => id !== socket.id);
            
            if (room.players.length === 0) {
                // 房间为空，删除房间
                delete rooms[data.roomId];
            } else if (room.host === socket.id) {
                // 房主离开，重新分配房主
                room.host = room.players[0];
            }
            
            players[socket.id].room = null;
            players[socket.id].status = 'online';
            
            socket.leave(data.roomId);
            
            // 通知房间内其他玩家
            io.to(data.roomId).emit('playerLeft', {
                playerId: socket.id,
                playerName: players[socket.id].name
            });
            
            // 广播在线玩家列表
            io.emit('playerList', Object.values(players).filter(p => p.status === 'online' || p.status === 'in-room'));
            
            console.log(`${players[socket.id].name} left room ${data.roomId}`);
        }
    });

    // 断开连接
    socket.on('disconnect', () => {
        const player = players[socket.id];
        if (player) {
            if (player.room) {
                const room = rooms[player.room];
                if (room) {
                    room.players = room.players.filter(id => id !== socket.id);
                    if (room.players.length === 0) {
                        delete rooms[player.room];
                    } else if (room.host === socket.id) {
                        room.host = room.players[0];
                    }
                    io.to(player.room).emit('playerLeft', {
                        playerId: socket.id,
                        playerName: player.name
                    });
                }
            }
            
            console.log(`${player.name} disconnected`);
            delete players[socket.id];
            
            // 广播在线玩家列表
            io.emit('playerList', Object.values(players).filter(p => p.status === 'online' || p.status === 'in-room'));
        }
    });
});

// 检查游戏是否结束
function checkGameOver(room, playerId) {
    const gameState = room.gameState;
    if (gameState.playerErrors[playerId] >= gameState.maxErrors) {
        gameState.isActive = false;
        const winner = room.players.find(id => id !== playerId);
        io.to(room.id).emit('gameEnded', {
            winner,
            gameState,
            reason: `${players[playerId].name} made too many errors`
        });
        console.log(`Game ended in room ${room.name} - ${players[playerId].name} lost`);
    }
}

// 启动服务器
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Game available at http://localhost:${PORT}`);
});