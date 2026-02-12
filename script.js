class WordChainGame {
    constructor() {
        this.usedWords = [];
        this.currentWord = null;
        this.score = 0;
        this.aiScore = 0;
        this.isGameActive = true;
        this.isLoading = false;
        this.isPlayerTurn = true; // true for player, false for AI
        this.gameMode = 'online'; // 'human', 'ai', 'practice', or 'online'
        this.difficulty = 'easy'; // 'easy', 'medium', 'hard'
        this.playerErrors = 0;
        this.maxErrors = 3;
        
        // Countdown variables
        this.countdownTime = 10; // 10 seconds
        this.currentCountdown = 10;
        this.countdownInterval = null;
        
        // Online mode variables
        this.onlinePlayers = [];
        this.currentRoom = null;
        this.playerName = '';
        this.socket = null;
        this.gameState = null;
        this.opponentName = '';
        
        this.initializeElements();
        this.bindEvents();
        this.initializeSocket();
        this.updateUI();
    }

    initializeElements() {
        this.elements = {
            wordInput: document.getElementById('word-input'),
            submitBtn: document.getElementById('submit-btn'),
            resetBtn: document.getElementById('reset-btn'),
            inputPrompt: document.getElementById('input-prompt'),
            message: document.getElementById('message'),
            score: document.getElementById('score'),
            aiScore: document.getElementById('ai-score'),
            currentWord: document.getElementById('current-word'),
            nextLetter: document.getElementById('next-letter'),
            currentTurn: document.getElementById('current-turn'),
            countdown: document.getElementById('countdown'),
            historyList: document.getElementById('history-list'),
            gameOverModal: document.getElementById('game-over-modal'),
            finalScore: document.getElementById('final-score'),
            totalWords: document.getElementById('total-words'),
            playAgainBtn: document.getElementById('play-again-btn'),
            closeModalBtn: document.getElementById('close-modal-btn'),
            humanModeBtn: document.getElementById('human-mode-btn'),
            aiModeBtn: document.getElementById('ai-mode-btn'),
            practiceModeBtn: document.getElementById('practice-mode-btn'),
            onlineModeBtn: document.getElementById('online-mode-btn'),
            easyBtn: document.getElementById('easy-btn'),
            mediumBtn: document.getElementById('medium-btn'),
            hardBtn: document.getElementById('hard-btn'),
            gameDifficulty: document.getElementById('game-difficulty'),
            onlineSection: document.getElementById('online-section'),
            playerList: document.getElementById('player-list'),
            refreshBtn: document.getElementById('refresh-btn'),
            createRoomBtn: document.getElementById('create-room-btn'),
            roomModal: document.getElementById('room-modal'),
            roomName: document.getElementById('room-name'),
            playerName: document.getElementById('player-name'),
            joinRoomBtn: document.getElementById('join-room-btn'),
            closeRoomModalBtn: document.getElementById('close-room-modal-btn')
        };
    }

    async isValidWord(word) {
        try {
            const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
            return response.ok;
        } catch (error) {
            console.error('Error validating word:', error);
            return false;
        }
    }

    // Initialize Socket.io connection
    initializeSocket() {
        // 连接到后端服务器
        this.socket = io();
        
        // 连接成功
        this.socket.on('connect', () => {
            console.log('Connected to server:', this.socket.id);
            this.showMessage('Connected to server', 'success');
        });
        
        // 连接失败
        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
            this.showMessage('Disconnected from server', 'error');
        });
        
        // 接收在线玩家列表
        this.socket.on('playerList', (players) => {
            this.onlinePlayers = players;
            this.updatePlayerList();
        });
        
        // 房间创建成功
        this.socket.on('roomCreated', (data) => {
            this.currentRoom = data.roomId;
            this.showMessage(`Room created: ${data.roomName}`, 'success');
            this.elements.roomModal.classList.remove('show');
        });
        
        // 玩家加入房间
        this.socket.on('playerJoined', (data) => {
            this.opponentName = data.playerName;
            this.showMessage(`${data.playerName} joined the room`, 'success');
        });
        
        // 玩家离开房间
        this.socket.on('playerLeft', (data) => {
            this.showMessage(`${data.playerName} left the room`, 'info');
        });
        
        // 游戏开始
        this.socket.on('gameStarted', (data) => {
            this.gameState = data.gameState;
            this.isGameActive = true;
            this.showMessage('Game started!', 'success');
            this.updateUI();
        });
        
        // 单词提交结果
        this.socket.on('wordResult', (data) => {
            if (data.valid) {
                this.showMessage(`${data.playerName} played: ${data.word}`, 'success');
                this.gameState = data.gameState;
                this.updateUI();
                this.updateHistory();
            } else {
                this.showMessage(data.message, 'error');
            }
        });
        
        // 游戏结束
        this.socket.on('gameEnded', (data) => {
            this.isGameActive = false;
            this.showMessage(`Game ended! Winner: ${data.winnerName || 'Opponent'}`, 'success');
            this.showModal();
        });
        
        // 错误信息
        this.socket.on('error', (data) => {
            this.showMessage(data.message, 'error');
        });
    }

    hasSameRoot(word1, word2) {
        // 检查是否完全相同
        if (word1 === word2) {
            return true;
        }
        
        // 允许元音变化（a, e, i, o, u）
        const vowels = 'aeiou';
        
        // 确保两个单词长度相近
        if (Math.abs(word1.length - word2.length) > 2) {
            return false;
        }
        
        // 检查是否只有元音不同
        let consonantMatches = 0;
        const maxLength = Math.max(word1.length, word2.length);
        
        for (let i = 0; i < maxLength; i++) {
            const char1 = word1[i];
            const char2 = word2[i];
            
            if (char1 && char2) {
                if (char1 === char2) {
                    consonantMatches++;
                } else if (vowels.includes(char1) && vowels.includes(char2)) {
                    // 元音变化，也算匹配
                    consonantMatches++;
                }
            }
        }
        
        // 如果大部分辅音匹配，认为有相同词根
        const minLength = Math.min(word1.length, word2.length);
        return consonantMatches >= minLength - 1;
    }
    
    // 启动倒计时
    startCountdown() {
        // 清除之前的倒计时
        this.stopCountdown();
        
        // 重置倒计时时间
        this.currentCountdown = this.countdownTime;
        this.updateCountdownDisplay();
        
        // 启动新的倒计时
        this.countdownInterval = setInterval(() => {
            this.currentCountdown--;
            this.updateCountdownDisplay();
            
            // 倒计时结束
            if (this.currentCountdown <= 0) {
                this.stopCountdown();
                this.handleCountdownEnd();
            }
        }, 1000);
    }
    
    // 重置倒计时
    resetCountdown() {
        this.startCountdown();
    }
    
    // 停止倒计时
    stopCountdown() {
        if (this.countdownInterval) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
        }
    }
    
    // 更新倒计时显示
    updateCountdownDisplay() {
        if (this.elements.countdown) {
            this.elements.countdown.textContent = this.currentCountdown;
            
            // 根据剩余时间改变颜色
            if (this.currentCountdown <= 3) {
                this.elements.countdown.className = 'countdown urgent';
            } else if (this.currentCountdown <= 7) {
                this.elements.countdown.className = 'countdown warning';
            } else {
                this.elements.countdown.className = 'countdown normal';
            }
        }
    }
    
    // 处理倒计时结束
    handleCountdownEnd() {
        if (!this.isGameActive || !this.isPlayerTurn || this.gameMode === 'online') return;
        
        // 倒计时结束，视为拼写错误
        this.showMessage('Times up! You didn\'t enter a word in time.', 'error');
        this.playerErrors++;
        this.checkGameOver();
        
        // 如果游戏未结束，切换回合
        if (this.isGameActive) {
            if (this.gameMode === 'ai') {
                // 切换到AI回合
                this.isPlayerTurn = false;
                this.updateUI();
                setTimeout(() => {
                    this.aiTurn();
                }, 500);
            } else if (this.gameMode === 'human') {
                // 人类模式，切换玩家回合
                this.isPlayerTurn = !this.isPlayerTurn;
                this.updateUI();
                this.startCountdown();
            }
        }
    }

    // AI单词库 - 扩大词汇量，包含更多常用单词
    getAIWordList() {
        return [
            // 水果和食物
            'apple', 'banana', 'orange', 'grape', 'strawberry', 'watermelon', 'pineapple', 'mango', 'lemon', 'cherry',
            'peach', 'pear', 'plum', 'kiwi', 'blueberry', 'raspberry', 'blackberry', 'apricot', 'avocado', 'coconut',
            'pizza', 'burger', 'pasta', 'salad', 'soup', 'steak', 'chicken', 'fish', 'rice', 'bread',
            
            // 动物
            'cat', 'dog', 'elephant', 'lion', 'tiger', 'bear', 'monkey', 'zebra', 'giraffe', 'kangaroo',
            'koala', 'panda', 'penguin', 'dolphin', 'whale', 'shark', 'crocodile', 'snake', 'lizard', 'turtle',
            'bird', 'eagle', 'hawk', 'owl', 'parrot', 'sparrow', 'duck', 'goose', 'chicken', 'turkey',
            'cow', 'horse', 'sheep', 'pig', 'goat', 'rabbit', 'deer', 'fox', 'wolf', 'bear',
            
            // 自然和环境
            'sun', 'moon', 'star', 'sky', 'cloud', 'rain', 'snow', 'wind', 'thunder', 'lightning',
            'earth', 'ocean', 'river', 'lake', 'mountain', 'hill', 'valley', 'forest', 'jungle', 'desert',
            'beach', 'island', 'volcano', 'waterfall', 'cave', 'field', 'meadow', 'garden', 'park', 'zoo',
            
            // 颜色和形状
            'red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'brown', 'black', 'white',
            'gray', 'silver', 'gold', 'bronze', 'copper', 'rainbow', 'color', 'shape', 'circle', 'square',
            'triangle', 'rectangle', 'oval', 'hexagon', 'octagon', 'pentagon', 'cylinder', 'sphere', 'cube', 'pyramid',
            
            // 动作和状态
            'walk', 'run', 'jump', 'swim', 'fly', 'climb', 'crawl', 'dance', 'sing', 'play',
            'work', 'study', 'learn', 'teach', 'help', 'love', 'hate', 'like', 'dislike', 'enjoy',
            'happy', 'sad', 'angry', 'excited', 'calm', 'brave', 'kind', 'smart', 'funny', 'friendly',
            'tired', 'hungry', 'thirsty', 'sleepy', 'awake', 'alive', 'dead', 'hot', 'cold', 'warm',
            
            // 物体和工具
            'house', 'building', 'car', 'bus', 'train', 'plane', 'ship', 'bicycle', 'motorcycle', 'truck',
            'computer', 'phone', 'tablet', 'laptop', 'television', 'radio', 'camera', 'watch', 'clock', 'lamp',
            'book', 'notebook', 'pen', 'pencil', 'paper', 'eraser', 'ruler', 'scissors', 'glue', 'tape',
            'knife', 'fork', 'spoon', 'plate', 'bowl', 'cup', 'glass', 'bottle', 'can', 'box',
            
            // 身体部位
            'head', 'hair', 'face', 'eye', 'ear', 'nose', 'mouth', 'tooth', 'tongue', 'lip',
            'neck', 'shoulder', 'arm', 'elbow', 'hand', 'finger', 'nail', 'chest', 'back', 'stomach',
            'waist', 'hip', 'leg', 'knee', 'foot', 'toe', 'heel', 'skin', 'muscle', 'bone',
            
            // 时间和季节
            'time', 'day', 'night', 'morning', 'afternoon', 'evening', 'week', 'month', 'year', 'century',
            'second', 'minute', 'hour', 'weekday', 'weekend', 'holiday', 'birthday', 'anniversary', 'festival', 'celebration',
            'spring', 'summer', 'autumn', 'winter', 'season', 'weather', 'climate', 'temperature', 'humidity', 'pressure',
            
            // 地点和场所
            'city', 'town', 'village', 'country', 'continent', 'planet', 'universe', 'galaxy', 'solar', 'system',
            'school', 'college', 'university', 'library', 'museum', 'theater', 'cinema', 'park', 'garden', 'zoo',
            'hospital', 'clinic', 'doctor', 'nurse', 'patient', 'medicine', 'treatment', 'operation', 'therapy', 'recovery',
            'store', 'shop', 'market', 'mall', 'supermarket', 'grocery', 'department', 'pharmacy', 'restaurant', 'cafe',
            
            // 抽象概念
            'idea', 'thought', 'feeling', 'emotion', 'opinion', 'belief', 'truth', 'lie', 'fact', 'fiction',
            'love', 'hate', 'friendship', 'enemy', 'family', 'relationship', 'marriage', 'divorce', 'parent', 'child',
            'success', 'failure', 'victory', 'defeat', 'win', 'lose', 'gain', 'loss', 'profit', 'loss',
            'freedom', 'slavery', 'justice', 'injustice', 'equality', 'inequality', 'peace', 'war', 'harmony', 'conflict'
        ];
    }

    // AI生成单词 - 智能单词选择策略
    generateAIWord() {
        const aiWords = this.getAIWordList();
        let validWords = [];

        if (this.currentWord) {
            const lastLetter = this.currentWord[this.currentWord.length - 1];
            validWords = aiWords.filter(word => 
                word[0] === lastLetter && 
                !this.usedWords.includes(word) &&
                !this.isWordEvolution(word, this.usedWords)
            );
        } else {
            // 第一个单词，可以是任何单词
            validWords = aiWords.filter(word => 
                !this.usedWords.includes(word)
            );
        }

        // 根据难度调整单词选择策略
        if (validWords.length > 0) {
            // 为每个单词计算分数，基于多个因素
            const scoredWords = validWords.map(word => {
                let score = 0;
                
                // 单词长度分数（越长分数越高）
                score += word.length * 2;
                
                // 结尾字母稀有度分数（越稀有的字母分数越高，限制玩家选择）
                const lastLetter = word[word.length - 1];
                const rareLetters = ['x', 'q', 'z', 'j', 'v', 'k', 'w'];
                if (rareLetters.includes(lastLetter)) {
                    score += 20;
                } else if (['y', 'p', 'f', 'b', 'm'].includes(lastLetter)) {
                    score += 10;
                }
                
                // 单词多样性分数（避免重复类别）
                const wordCategory = this.getWordCategory(word);
                const usedCategories = this.usedWords.map(w => this.getWordCategory(w));
                if (!usedCategories.includes(wordCategory)) {
                    score += 15;
                }
                
                return { word, score };
            });
            
            // 根据难度级别调整选择策略
            if (this.difficulty === 'hard') {
                // 困难模式：选择分数最高的单词
                scoredWords.sort((a, b) => b.score - a.score);
                // 选择前5个最高分的单词之一
                const topWords = scoredWords.slice(0, Math.min(5, scoredWords.length));
                return topWords[Math.floor(Math.random() * topWords.length)].word;
            } else if (this.difficulty === 'medium') {
                // 中等模式：混合策略，70%选择高分单词，30%随机选择
                if (Math.random() < 0.7) {
                    scoredWords.sort((a, b) => b.score - a.score);
                    const topWords = scoredWords.slice(0, Math.min(10, scoredWords.length));
                    return topWords[Math.floor(Math.random() * topWords.length)].word;
                } else {
                    return validWords[Math.floor(Math.random() * validWords.length)];
                }
            } else {
                // 简单模式：选择较短的单词，避免使用稀有结尾字母
                const easyWords = validWords.filter(word => {
                    const lastLetter = word[word.length - 1];
                    const rareLetters = ['x', 'q', 'z', 'j', 'v', 'k', 'w'];
                    return word.length <= 5 && !rareLetters.includes(lastLetter);
                });
                
                if (easyWords.length > 0) {
                    return easyWords[Math.floor(Math.random() * easyWords.length)];
                } else {
                    // 如果没有简单单词，随机选择
                    return validWords[Math.floor(Math.random() * validWords.length)];
                }
            }
        }
        return null;
    }
    
    // 获取单词类别（用于多样性计算）
    getWordCategory(word) {
        const categories = {
            fruits: ['apple', 'banana', 'orange', 'grape', 'strawberry', 'watermelon', 'pineapple', 'mango', 'lemon', 'cherry', 'peach', 'pear', 'plum', 'kiwi', 'blueberry', 'raspberry', 'blackberry', 'apricot', 'avocado', 'coconut'],
            animals: ['cat', 'dog', 'elephant', 'lion', 'tiger', 'bear', 'monkey', 'zebra', 'giraffe', 'kangaroo', 'koala', 'panda', 'penguin', 'dolphin', 'whale', 'shark', 'crocodile', 'snake', 'lizard', 'turtle', 'bird', 'eagle', 'hawk', 'owl', 'parrot', 'sparrow', 'duck', 'goose', 'chicken', 'turkey', 'cow', 'horse', 'sheep', 'pig', 'goat', 'rabbit', 'deer', 'fox', 'wolf'],
            nature: ['sun', 'moon', 'star', 'sky', 'cloud', 'rain', 'snow', 'wind', 'thunder', 'lightning', 'earth', 'ocean', 'river', 'lake', 'mountain', 'hill', 'valley', 'forest', 'jungle', 'desert', 'beach', 'island', 'volcano', 'waterfall', 'cave', 'field', 'meadow', 'garden', 'park', 'zoo'],
            colors: ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'brown', 'black', 'white', 'gray', 'silver', 'gold', 'bronze', 'copper', 'rainbow', 'color'],
            actions: ['walk', 'run', 'jump', 'swim', 'fly', 'climb', 'crawl', 'dance', 'sing', 'play', 'work', 'study', 'learn', 'teach', 'help', 'love', 'hate', 'like', 'dislike', 'enjoy'],
            emotions: ['happy', 'sad', 'angry', 'excited', 'calm', 'brave', 'kind', 'smart', 'funny', 'friendly', 'tired', 'hungry', 'thirsty', 'sleepy', 'awake', 'alive', 'dead', 'hot', 'cold', 'warm'],
            objects: ['house', 'building', 'car', 'bus', 'train', 'plane', 'ship', 'bicycle', 'motorcycle', 'truck', 'computer', 'phone', 'tablet', 'laptop', 'television', 'radio', 'camera', 'watch', 'clock', 'lamp', 'book', 'notebook', 'pen', 'pencil', 'paper', 'eraser', 'ruler', 'scissors', 'glue', 'tape', 'knife', 'fork', 'spoon', 'plate', 'bowl', 'cup', 'glass', 'bottle', 'can', 'box'],
            body: ['head', 'hair', 'face', 'eye', 'ear', 'nose', 'mouth', 'tooth', 'tongue', 'lip', 'neck', 'shoulder', 'arm', 'elbow', 'hand', 'finger', 'nail', 'chest', 'back', 'stomach', 'waist', 'hip', 'leg', 'knee', 'foot', 'toe', 'heel', 'skin', 'muscle', 'bone'],
            time: ['time', 'day', 'night', 'morning', 'afternoon', 'evening', 'week', 'month', 'year', 'century', 'second', 'minute', 'hour', 'weekday', 'weekend', 'holiday', 'birthday', 'anniversary', 'festival', 'celebration', 'spring', 'summer', 'autumn', 'winter', 'season', 'weather', 'climate', 'temperature', 'humidity', 'pressure'],
            places: ['city', 'town', 'village', 'country', 'continent', 'planet', 'universe', 'galaxy', 'solar', 'system', 'school', 'college', 'university', 'library', 'museum', 'theater', 'cinema', 'park', 'garden', 'zoo', 'hospital', 'clinic', 'doctor', 'nurse', 'patient', 'medicine', 'treatment', 'operation', 'therapy', 'recovery', 'store', 'shop', 'market', 'mall', 'supermarket', 'grocery', 'department', 'pharmacy', 'restaurant', 'cafe'],
            abstract: ['idea', 'thought', 'feeling', 'emotion', 'opinion', 'belief', 'truth', 'lie', 'fact', 'fiction', 'love', 'hate', 'friendship', 'enemy', 'family', 'relationship', 'marriage', 'divorce', 'parent', 'child', 'success', 'failure', 'victory', 'defeat', 'win', 'lose', 'gain', 'loss', 'profit', 'loss', 'freedom', 'slavery', 'justice', 'injustice', 'equality', 'inequality', 'peace', 'war', 'harmony', 'conflict']
        };
        
        for (const [category, words] of Object.entries(categories)) {
            if (words.includes(word)) {
                return category;
            }
        }
        return 'other';
    }

    // AI回合 - 智能思考过程
    async aiTurn() {
        if (!this.isGameActive || this.gameMode !== 'ai' || this.isPlayerTurn) return;

        this.isLoading = true;
        this.updateUI();

        // 动态调整思考时间，根据难度、单词长度和游戏状态
        let baseThinkTime = 1000;
        if (this.difficulty === 'hard') {
            baseThinkTime = 600; // 困难模式思考时间更短
        } else if (this.difficulty === 'medium') {
            baseThinkTime = 900;
        } else {
            baseThinkTime = 1500; // 简单模式思考时间更长
        }

        // 根据当前单词长度调整思考时间
        if (this.currentWord) {
            const wordLength = this.currentWord.length;
            baseThinkTime += wordLength * 100; // 单词越长，思考时间越长
        }

        // 模拟思考过程，显示不同的思考状态
        const thinkStates = [
            'AI is thinking...',
            'AI is considering options...',
            'AI is searching for a word...',
            'AI has an idea...'
        ];

        // 随机选择几个思考状态显示
        const displayStates = thinkStates.slice(0, Math.floor(Math.random() * 2) + 2);
        for (const state of displayStates) {
            this.elements.inputPrompt.textContent = state;
            await new Promise(resolve => setTimeout(resolve, baseThinkTime / displayStates.length));
        }

        try {
            // 生成多个候选单词，选择最佳的一个
            let bestWord = null;
            let bestScore = -1;
            const maxAttempts = 5; // 最多尝试5次生成单词
            
            for (let attempt = 0; attempt < maxAttempts; attempt++) {
                const candidateWord = this.generateAIWord();
                if (candidateWord) {
                    // 验证单词是否有效
                    const isValid = await this.isValidWord(candidateWord);
                    if (isValid) {
                        // 计算单词分数
                        const wordScore = this.calculateWordScore(candidateWord);
                        if (wordScore > bestScore) {
                            bestScore = wordScore;
                            bestWord = candidateWord;
                        }
                    }
                }
            }

            if (bestWord) {
                // 添加单词
                this.usedWords.push(bestWord);
                this.currentWord = bestWord;
                this.aiScore++;
                
                // 根据难度显示不同的AI消息
                let aiMessage = `AI played: ${bestWord}`;
                if (this.difficulty === 'hard') {
                    const cleverMessages = [
                        `AI played: ${bestWord} - Got it!`,
                        `AI played: ${bestWord} - Easy peasy!`,
                        `AI played: ${bestWord} - That was clever!`,
                        `AI played: ${bestWord} - Try to beat that!`
                    ];
                    aiMessage = cleverMessages[Math.floor(Math.random() * cleverMessages.length)];
                } else if (this.difficulty === 'medium') {
                    const normalMessages = [
                        `AI played: ${bestWord}`,
                        `AI played: ${bestWord} - Nice one!`,
                        `AI played: ${bestWord} - Let's keep going!`
                    ];
                    aiMessage = normalMessages[Math.floor(Math.random() * normalMessages.length)];
                }
                
                this.showMessage(aiMessage, 'success');
                this.updateUI();
                this.updateHistory();
                
                // 切换回玩家回合
                this.isPlayerTurn = true;
                this.updateUI();
            } else {
                // AI无法生成单词，游戏结束
                this.showMessage('AI cannot think of a valid word. You win!', 'success');
                this.endGame();
            }
        } catch (error) {
            console.error('AI turn error:', error);
            this.showMessage('AI encountered an error. Please try again.', 'error');
            // 出错后仍然切换回玩家回合
            this.isPlayerTurn = true;
        } finally {
            this.isLoading = false;
            this.updateUI();
        }
    }
    
    // 计算单词分数（用于AI选择最佳单词）
    calculateWordScore(word) {
        let score = 0;
        
        // 单词长度分数
        score += word.length * 2;
        
        // 结尾字母稀有度分数
        const lastLetter = word[word.length - 1];
        const rareLetters = ['x', 'q', 'z', 'j', 'v', 'k', 'w'];
        if (rareLetters.includes(lastLetter)) {
            score += 20;
        } else if (['y', 'p', 'f', 'b', 'm'].includes(lastLetter)) {
            score += 10;
        }
        
        // 单词多样性分数
        const wordCategory = this.getWordCategory(word);
        const usedCategories = this.usedWords.map(w => this.getWordCategory(w));
        if (!usedCategories.includes(wordCategory)) {
            score += 15;
        }
        
        // 单词复杂度分数（包含更多不同字母）
        const uniqueLetters = new Set(word).size;
        score += uniqueLetters * 1.5;
        
        return score;
    }

    isWordEvolution(newWord, usedWords) {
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
            
            // 检查是否是前缀变化
            const prefixes = ['un', 're', 'in', 'im', 'il', 'ir', 'dis', 'en', 'em', 'non', 'over', 'mis', 'out', 'pre', 'post', 'inter', 'super', 'sub', 'anti', 'auto'];
            for (const prefix of prefixes) {
                if (newWord === prefix + usedWord || usedWord === prefix + newWord) {
                    return true;
                }
            }
            
            // 检查是否是后缀变化
            const suffixes = ['ly', 'er', 'est', 'ing', 'ed', 's', 'es', 'ment', 'ness', 'ity', 'ty', 'al', 'ial', 'ful', 'ous', 'ive', 'less', 'able', 'ible', 'en', 'ify', 'fy', 'ize', 'ise', 'ion', 'tion', 'sion', 'ation', 'ition', 'ness', 'hood', 'ship', 'dom', 'ity', 'ty', 'cy', 'ance', 'ence', 'ant', 'ent', 'ist', 'ian', 'ize', 'ise', 'ify', 'fy'];
            for (const suffix of suffixes) {
                if (newWord.endsWith(suffix) && newWord.slice(0, -suffix.length) === usedWord ||
                    usedWord.endsWith(suffix) && usedWord.slice(0, -suffix.length) === newWord) {
                    return true;
                }
            }
            
            // 特殊处理：检查是否有相同词根的变化（如 locate -> location, evolve -> evolution）
            if (Math.abs(newWord.length - usedWord.length) <= 6) {
                // 提取可能的词根（考虑元音变化）
                const minLength = Math.min(newWord.length, usedWord.length);
                for (let i = 3; i < minLength; i++) {
                    // 基本词根匹配
                    const root1 = newWord.substring(0, i);
                    const root2 = usedWord.substring(0, i);
                    
                    // 检查是否有相同词根（允许元音变化）
                    const hasSameRoot = this.hasSameRoot(root1, root2);
                    
                    if (hasSameRoot) {
                        // 检查剩余部分是否是常见的词缀
                        const suffix1 = newWord.substring(i);
                        const suffix2 = usedWord.substring(i);
                        const commonAffixes = ['ion', 'tion', 'sion', 'ation', 'ition', 'ate', 'ify', 'fy', 'ize', 'ise', 'ing', 'ed', 'er', 'est', 'ly', 'ment', 'ness'];
                        if (commonAffixes.includes(suffix1) || commonAffixes.includes(suffix2)) {
                            return true;
                        }
                    }
                }
                
                // 特殊处理常见的词根变化（如 evolve -> evolution）
                const commonTransformations = [
                    {from: 'olve', to: 'olution'},
                    {from: 'ject', to: 'jection'},
                    {from: 'vert', to: 'version'},
                    {from: 'form', to: 'formation'},
                    {from: 'create', to: 'creation'},
                    {from: 'evolve', to: 'evolution'},
                    {from: 'develop', to: 'development'},
                    {from: 'educate', to: 'education'},
                    {from: 'communicate', to: 'communication'}
                ];
                
                for (const transformation of commonTransformations) {
                    if ((newWord.includes(transformation.to) && usedWord.includes(transformation.from)) ||
                        (usedWord.includes(transformation.to) && newWord.includes(transformation.from))) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    bindEvents() {
        this.elements.submitBtn.addEventListener('click', () => this.handleSubmit());
        this.elements.resetBtn.addEventListener('click', () => this.resetGame());
        this.elements.wordInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.handleSubmit();
            }
        });

        this.elements.playAgainBtn.addEventListener('click', () => {
            this.hideModal();
            this.resetGame();
        });

        this.elements.closeModalBtn.addEventListener('click', () => {
            this.hideModal();
        });

        this.elements.humanModeBtn.addEventListener('click', () => {
            this.setGameMode('human');
        });

        this.elements.aiModeBtn.addEventListener('click', () => {
            this.setGameMode('ai');
        });

        this.elements.practiceModeBtn.addEventListener('click', () => {
            this.setGameMode('practice');
        });

        this.elements.onlineModeBtn.addEventListener('click', () => {
            this.setGameMode('online');
        });

        this.elements.refreshBtn.addEventListener('click', () => {
            this.refreshPlayerList();
        });

        this.elements.createRoomBtn.addEventListener('click', () => {
            this.showRoomModal();
        });

        this.elements.joinRoomBtn.addEventListener('click', () => {
            this.createAndJoinRoom();
        });

        this.elements.closeRoomModalBtn.addEventListener('click', () => {
            this.hideRoomModal();
        });

        this.elements.easyBtn.addEventListener('click', () => {
            this.setDifficulty('easy');
        });

        this.elements.mediumBtn.addEventListener('click', () => {
            this.setDifficulty('medium');
        });

        this.elements.hardBtn.addEventListener('click', () => {
            this.setDifficulty('hard');
        });
    }

    setDifficulty(level) {
        this.difficulty = level;
        this.resetGame();

        // 更新按钮状态
        [this.elements.easyBtn, this.elements.mediumBtn, this.elements.hardBtn].forEach(btn => {
            btn.classList.remove('active', 'btn-primary');
            btn.classList.add('btn-secondary');
        });

        const activeBtn = this.elements[`${level}Btn`];
        activeBtn.classList.add('active', 'btn-primary');
        activeBtn.classList.remove('btn-secondary');

        this.showMessage(`Difficulty set to ${level.charAt(0).toUpperCase() + level.slice(1)}`, 'success');
    }

    setGameMode(mode) {
        this.gameMode = mode;
        this.resetGame();

        // 重置所有按钮状态
        [this.elements.humanModeBtn, this.elements.aiModeBtn, this.elements.practiceModeBtn, this.elements.onlineModeBtn].forEach(btn => {
            btn.classList.remove('active', 'btn-primary');
            btn.classList.add('btn-secondary');
        });

        if (mode === 'human') {
            this.elements.humanModeBtn.classList.add('active', 'btn-primary');
            this.elements.humanModeBtn.classList.remove('btn-secondary');
            // 隐藏难度选择和在线部分
            if (this.elements.gameDifficulty) {
                this.elements.gameDifficulty.style.display = 'none';
            }
            if (this.elements.onlineSection) {
                this.elements.onlineSection.style.display = 'none';
            }
            this.showMessage('Game mode set to Human vs Human', 'success');
        } else if (mode === 'ai') {
            this.elements.aiModeBtn.classList.add('active', 'btn-primary');
            this.elements.aiModeBtn.classList.remove('btn-secondary');
            // 显示难度选择，隐藏在线部分
            if (this.elements.gameDifficulty) {
                this.elements.gameDifficulty.style.display = 'block';
            }
            if (this.elements.onlineSection) {
                this.elements.onlineSection.style.display = 'none';
            }
            this.showMessage('Game mode set to Human vs AI', 'success');
        } else if (mode === 'practice') {
            this.elements.practiceModeBtn.classList.add('active', 'btn-primary');
            this.elements.practiceModeBtn.classList.remove('btn-secondary');
            // 隐藏难度选择和在线部分
            if (this.elements.gameDifficulty) {
                this.elements.gameDifficulty.style.display = 'none';
            }
            if (this.elements.onlineSection) {
                this.elements.onlineSection.style.display = 'none';
            }
            this.showMessage('Game mode set to Practice Mode. No error limits!', 'success');
        } else if (mode === 'online') {
            this.elements.onlineModeBtn.classList.add('active', 'btn-primary');
            this.elements.onlineModeBtn.classList.remove('btn-secondary');
            // 隐藏难度选择，显示在线部分
            if (this.elements.gameDifficulty) {
                this.elements.gameDifficulty.style.display = 'none';
            }
            if (this.elements.onlineSection) {
                this.elements.onlineSection.style.display = 'block';
            }
            // 刷新玩家列表
            this.refreshPlayerList();
            this.showMessage('Game mode set to Online Mode', 'success');
        }
    }

    async handleSubmit() {
        if (!this.isGameActive || this.isLoading || (!this.isPlayerTurn && this.gameMode === 'ai')) return;

        const userInput = this.elements.wordInput.value.trim();
        this.elements.wordInput.value = '';

        if (!userInput) {
            this.showMessage('Please enter a word.', 'error');
            return;
        }

        // 重置倒计时
        this.resetCountdown();

        this.isLoading = true;
        this.elements.submitBtn.disabled = true;
        this.elements.submitBtn.textContent = 'Checking...';

        try {
            const result = await this.addWord(userInput);
            if (!result) {
                this.endGame();
            } else if (this.gameMode === 'ai') {
                // 切换到AI回合
                this.isPlayerTurn = false;
                this.updateUI();
                // 延迟一下让玩家看到结果，然后执行AI回合
                setTimeout(() => {
                    this.aiTurn();
                }, 500);
            } else if (this.gameMode === 'human') {
                // 人类模式，切换玩家回合
                this.isPlayerTurn = !this.isPlayerTurn;
                this.updateUI();
                this.startCountdown();
            }
            // 练习模式不需要切换回合
        } catch (error) {
            console.error('Error submitting word:', error);
            this.showMessage('An error occurred. Please try again.', 'error');
        } finally {
            this.isLoading = false;
            this.elements.submitBtn.disabled = false;
            this.elements.submitBtn.textContent = 'Submit';
        }
    }

    async addWord(word) {
        word = word.toLowerCase().trim();

        if (word === 'quit') {
            return false;
        }

        if (!/^[a-z]+$/.test(word)) {
            this.showMessage('Please enter only letters.', 'error');
            if (this.gameMode !== 'practice') {
                this.playerErrors++;
                this.checkGameOver();
            }
            return true;
        }

        if (word.length < 2) {
            this.showMessage('Words must be at least 2 letters long.', 'error');
            if (this.gameMode !== 'practice') {
                this.playerErrors++;
                this.checkGameOver();
            }
            return true;
        }

        if (this.usedWords.includes(word)) {
            this.showMessage('This word has already been used.', 'error');
            if (this.gameMode !== 'practice') {
                this.playerErrors++;
                this.checkGameOver();
            }
            return true;
        }

        if (this.usedWords.length > 0 && this.isWordEvolution(word, this.usedWords)) {
            this.showMessage('This word is a variation of a previously used word.', 'error');
            if (this.gameMode !== 'practice') {
                this.playerErrors++;
                this.checkGameOver();
            }
            return true;
        }

        const isValid = await this.isValidWord(word);
        if (!isValid) {
            this.showMessage('This is not a valid word.', 'error');
            if (this.gameMode !== 'practice') {
                this.playerErrors++;
                this.checkGameOver();
            }
            return true;
        }

        if (this.currentWord) {
            const lastLetter = this.currentWord[this.currentWord.length - 1];
            if (word[0] !== lastLetter) {
                this.showMessage(`The word must start with '${lastLetter}'.`, 'error');
                if (this.gameMode !== 'practice') {
                    this.playerErrors++;
                    this.checkGameOver();
                }
                return true;
            }
        }

        // 重置错误计数
        this.playerErrors = 0;
        this.usedWords.push(word);
        this.currentWord = word;
        this.score++;

        this.showMessage(`Good! Current score: ${this.score}`, 'success');
        this.updateUI();
        this.updateHistory();

        return true;
    }

    checkGameOver() {
        if (this.playerErrors >= this.maxErrors) {
            this.showMessage(`Game Over! You made ${this.maxErrors} errors.`, 'error');
            this.endGame();
        } else {
            this.showMessage(`Error ${this.playerErrors}/${this.maxErrors}`, 'error');
        }
    }

    updateUI() {
        this.elements.score.textContent = this.score;
        this.elements.aiScore.textContent = this.aiScore;
        this.elements.currentWord.textContent = this.currentWord || 'None';
        this.elements.currentTurn.textContent = this.isPlayerTurn ? 'Player' : 'AI';

        if (this.currentWord) {
            const nextLetter = this.currentWord[this.currentWord.length - 1];
            this.elements.nextLetter.textContent = nextLetter.toUpperCase();
            if (this.isPlayerTurn || this.gameMode === 'human' || this.gameMode === 'practice') {
                if (this.gameMode === 'practice') {
                    this.elements.inputPrompt.textContent = `Enter a word starting with '${nextLetter}': Practice Mode`;
                } else {
                    this.elements.inputPrompt.textContent = `Enter a word starting with '${nextLetter}': Errors: ${this.playerErrors}/${this.maxErrors}`;
                }
            } else {
                this.elements.inputPrompt.textContent = 'AI is thinking...';
            }
        } else {
            this.elements.nextLetter.textContent = 'Any';
            if (this.isPlayerTurn || this.gameMode === 'human' || this.gameMode === 'practice') {
                if (this.gameMode === 'practice') {
                    this.elements.inputPrompt.textContent = 'Enter the first word: Practice Mode';
                } else {
                    this.elements.inputPrompt.textContent = `Enter the first word: Errors: ${this.playerErrors}/${this.maxErrors}`;
                }
            } else {
                this.elements.inputPrompt.textContent = 'AI is thinking...';
            }
        }

        // 根据游戏模式和回合状态禁用/启用输入
        if (!this.isPlayerTurn && this.gameMode === 'ai') {
            this.elements.wordInput.disabled = true;
            this.elements.submitBtn.disabled = true;
            // AI回合时停止倒计时
            this.stopCountdown();
        } else {
            this.elements.wordInput.disabled = false;
            if (!this.isLoading) {
                this.elements.submitBtn.disabled = false;
            }
            // 玩家回合时启动倒计时（非在线模式）
            if (this.isPlayerTurn && this.isGameActive && this.gameMode !== 'online') {
                this.startCountdown();
            }
        }
    }

    updateHistory() {
        this.elements.historyList.innerHTML = '';

        if (this.usedWords.length === 0) {
            const emptyMessage = document.createElement('div');
            emptyMessage.className = 'empty-history';
            emptyMessage.textContent = 'No words used yet. Start the game!';
            this.elements.historyList.appendChild(emptyMessage);
            return;
        }

        this.usedWords.forEach((word, index) => {
            const historyItem = document.createElement('div');
            historyItem.className = 'history-item';
            historyItem.textContent = word;
            historyItem.style.animationDelay = `${index * 0.1}s`;
            this.elements.historyList.appendChild(historyItem);
        });
    }

    showMessage(text, type = 'info') {
        const messageElement = this.elements.message;
        messageElement.textContent = text;
        messageElement.className = `message ${type}`;

        setTimeout(() => {
            messageElement.className = 'message';
        }, 3000);
    }

    endGame() {
        this.isGameActive = false;
        if (this.gameMode === 'ai') {
            this.elements.finalScore.textContent = `${this.score} (Player) vs ${this.aiScore} (AI)`;
        } else if (this.gameMode === 'practice') {
            this.elements.finalScore.textContent = `Practice Mode - Score: ${this.score}`;
        } else {
            this.elements.finalScore.textContent = this.score;
        }
        this.elements.totalWords.textContent = this.usedWords.length;
        this.showModal();
    }

    resetGame() {
        this.usedWords = [];
        this.currentWord = null;
        this.score = 0;
        this.aiScore = 0;
        this.isGameActive = true;
        this.isPlayerTurn = true;
        this.playerErrors = 0;
        // 重置倒计时
        this.stopCountdown();
        this.updateUI();
        this.updateHistory();
        this.showMessage('Game reset. Ready to start!', 'success');
    }

    showModal() {
        this.elements.gameOverModal.classList.add('show');
    }

    hideModal() {
        this.elements.gameOverModal.classList.remove('show');
    }

    // Online mode methods
    async refreshPlayerList() {
        this.isLoading = true;
        this.elements.refreshBtn.disabled = true;
        this.elements.refreshBtn.textContent = 'Refreshing...';

        try {
            // 发送刷新请求到服务器
            this.socket.emit('refreshPlayers');
            this.showMessage('Player list refreshed', 'success');
        } catch (error) {
            console.error('Error refreshing player list:', error);
            this.showMessage('Failed to refresh player list', 'error');
        } finally {
            this.isLoading = false;
            this.elements.refreshBtn.disabled = false;
            this.elements.refreshBtn.textContent = 'Refresh List';
        }
    }

    updatePlayerList() {
        const playerList = this.elements.playerList;
        playerList.innerHTML = '';

        if (this.onlinePlayers.length === 0) {
            const emptyItem = document.createElement('div');
            emptyItem.className = 'empty-list';
            emptyItem.textContent = 'No online players yet';
            playerList.appendChild(emptyItem);
            return;
        }

        this.onlinePlayers.forEach(player => {
            const playerItem = document.createElement('div');
            playerItem.className = 'player-item';

            const playerInfo = document.createElement('div');
            playerInfo.className = 'player-info';

            const playerName = document.createElement('div');
            playerName.className = 'player-name';
            playerName.textContent = player.name;

            const playerStatus = document.createElement('div');
            playerStatus.className = 'player-status';
            playerStatus.textContent = player.status === 'online' ? 'Online' : `In Room: ${player.room}`;

            playerInfo.appendChild(playerName);
            playerInfo.appendChild(playerStatus);

            const playerActions = document.createElement('div');
            playerActions.className = 'player-actions';

            if (player.status === 'online') {
                const challengeBtn = document.createElement('button');
                challengeBtn.className = 'btn-primary';
                challengeBtn.textContent = 'Challenge';
                challengeBtn.addEventListener('click', () => {
                    this.challengePlayer(player);
                });
                playerActions.appendChild(challengeBtn);
            } else {
                const joinBtn = document.createElement('button');
                joinBtn.className = 'btn-secondary';
                joinBtn.textContent = 'Join Room';
                joinBtn.addEventListener('click', () => {
                    this.joinRoom(player.room);
                });
                playerActions.appendChild(joinBtn);
            }

            playerItem.appendChild(playerInfo);
            playerItem.appendChild(playerActions);
            playerList.appendChild(playerItem);
        });
    }

    showRoomModal() {
        this.elements.roomModal.classList.add('show');
    }

    hideRoomModal() {
        this.elements.roomModal.classList.remove('show');
        this.elements.roomName.value = '';
        this.elements.playerName.value = '';
    }

    async createAndJoinRoom() {
        const roomName = this.elements.roomName.value.trim();
        const playerName = this.elements.playerName.value.trim();

        if (!roomName || !playerName) {
            this.showMessage('Please enter room name and your name', 'error');
            return;
        }

        this.isLoading = true;
        this.elements.joinRoomBtn.disabled = true;
        this.elements.joinRoomBtn.textContent = 'Creating...';

        try {
            // 注册玩家
            this.socket.emit('register', { name: playerName });
            this.playerName = playerName;
            
            // 创建房间
            this.socket.emit('createRoom', { name: roomName });
        } catch (error) {
            console.error('Error creating room:', error);
            this.showMessage('Failed to create room', 'error');
        } finally {
            this.isLoading = false;
            this.elements.joinRoomBtn.disabled = false;
            this.elements.joinRoomBtn.textContent = 'Create & Join';
        }
    }

    challengePlayer(player) {
        this.showMessage(`Challenging ${player.name}...`, 'info');
        // 发送挑战请求到服务器
        this.socket.emit('challengePlayer', { playerId: player.id });
    }

    joinRoom(roomId) {
        this.showMessage(`Joining room...`, 'info');
        // 发送加入房间请求到服务器
        this.socket.emit('joinRoom', { roomId });
    }

    startOnlineGame() {
        if (this.currentRoom) {
            this.socket.emit('startGame', { roomId: this.currentRoom });
        }
    }

    resetGame() {
        this.usedWords = [];
        this.currentWord = null;
        this.score = 0;
        this.aiScore = 0;
        this.isGameActive = true;
        this.isPlayerTurn = true;
        this.playerErrors = 0;
        this.updateUI();
        this.updateHistory();
        this.showMessage('Game reset. Ready to start!', 'success');
    }
}

// Initialize the game when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new WordChainGame();
});