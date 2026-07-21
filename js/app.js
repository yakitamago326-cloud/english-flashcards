/**
 * 英単語フラッシュカード Web アプリ
 * メイン JavaScript ファイル
 * バージョン：1.2.0
 * 
 * 機能:
 * - JSON データの読み込みと管理
 * - LocalStorage によるデータ保存
 * - フラッシュカード学習機能
 * - 忘却曲線（Spaced Repetition）
 * - 統計・履歴管理
 * - PWA 対応
 * 
 * 更新履歴 v1.2.0:
 * - カードの 3D アニメーションを改善
 * - UI/UX の大幅な改善
 * - 日本語→英語モードでの表示バグ修正
 */

// ============================================
// グローバル定数・設定
// ============================================

const CONFIG = {
    STORAGE_KEYS: {
        WORD_DATA: 'flashcard_wordData',
        LEARNED_WORDS: 'flashcard_learnedWords',
        DIFFICULT_WORDS: 'flashcard_difficultWords',
        FAVORITE_WORDS: 'flashcard_favoriteWords',
        WRONG_WORDS: 'flashcard_wrongWords',
        SETTINGS: 'flashcard_settings',
        HISTORY: 'flashcard_history',
        DAILY_GOAL: 'flashcard_dailyGoal',
        WORD_STATS: 'flashcard_wordStats'
    },
    LESSONS: [3, 4],
    PARTS_PER_LESSON: 4,
    AUTO_PLAY_INTERVALS: {
        off: 0,
        '3': 3000,
        '5': 5000,
        '10': 10000
    }
};

// ============================================
// アプリケーション状態管理
// ============================================

const AppState = {
    // 現在のページ
    currentPage: 'home',
    
    // 学習中の単語リスト
    learningWords: [],
    
    // 現在の学習インデックス
    currentIndex: 0,
    
    // 学習結果
    sessionResults: {
        remembered: 0,
        wrong: 0,
        startTime: null,
        endTime: null
    },
    
    // 現在の設定
    settings: {
        questionDirection: 'enToJa',
        questionOrder: 'sequential',
        learningTarget: 'all',
        typingMode: false,
        autoPlay: 'off',
        selectedLessons: [],
        selectedParts: []
    },
    
    // カードの表裏状態
    cardFlipped: false,
    
    // 自動再生タイマー
    autoPlayTimer: null
};

// ============================================
// データ管理クラス
// ============================================

class DataManager {
    /**
     * LocalStorage からデータを取得
     */
    static get(key) {
        try {
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : null;
        } catch (e) {
            console.error('LocalStorage read error:', e);
            return null;
        }
    }

    /**
     * LocalStorage にデータを保存
     */
    static set(key, value) {
        try {
            localStorage.setItem(key, value);
            return true;
        } catch (e) {
            console.error('LocalStorage write error:', e);
            return false;
        }
    }

    /**
     * JSON ファイルから単語データを読み込む
     */
    static async loadWordData() {
        const existingData = this.get(CONFIG.STORAGE_KEYS.WORD_DATA);
        if (existingData && existingData.length > 0) {
            return existingData;
        }

        // JSON ファイルからデータを読み込む
        const allWords = [];
        
        for (const lesson of CONFIG.LESSONS) {
            for (let part = 1; part <= CONFIG.PARTS_PER_LESSON; part++) {
                try {
                    const response = await fetch(`data/lesson${lesson}_part${part}.json`);
                    if (response.ok) {
                        const words = await response.json();
                        allWords.push(...words);
                    }
                } catch (e) {
                    console.warn(`Failed to load lesson${lesson}_part${part}.json`, e);
                }
            }
        }

        if (allWords.length > 0) {
            this.set(CONFIG.STORAGE_KEYS.WORD_DATA, JSON.stringify(allWords));
        }

        return allWords;
    }

    /**
     * 単語 ID を生成（lesson_part_english の組み合わせ）
     */
    static generateWordId(word) {
        return `${word.lesson}_${word.part}_${word.english.replace(/\s+/g, '_')}`;
    }

    /**
     * 学習済み単語を取得
     */
    static getLearnedWords() {
        return this.get(CONFIG.STORAGE_KEYS.LEARNED_WORDS) || [];
    }

    /**
     * 単語を学習済みにマーク
     */
    static markAsLearned(wordId) {
        const learned = this.getLearnedWords();
        if (!learned.includes(wordId)) {
            learned.push(wordId);
            this.set(CONFIG.STORAGE_KEYS.LEARNED_WORDS, JSON.stringify(learned));
        }
    }

    /**
     * 苦手単語を取得
     */
    static getDifficultWords() {
        return this.get(CONFIG.STORAGE_KEYS.DIFFICULT_WORDS) || [];
    }

    /**
     * 単語を苦手にマーク
     */
    static markAsDifficult(wordId) {
        const difficult = this.getDifficultWords();
        if (!difficult.includes(wordId)) {
            difficult.push(wordId);
            this.set(CONFIG.STORAGE_KEYS.DIFFICULT_WORDS, JSON.stringify(difficult));
        }
    }

    /**
     * 苦手から解除
     */
    static removeFromDifficult(wordId) {
        const difficult = this.getDifficultWords();
        const index = difficult.indexOf(wordId);
        if (index > -1) {
            difficult.splice(index, 1);
            this.set(CONFIG.STORAGE_KEYS.DIFFICULT_WORDS, JSON.stringify(difficult));
        }
    }

    /**
     * お気に入り単語を取得
     */
    static getFavoriteWords() {
        return this.get(CONFIG.STORAGE_KEYS.FAVORITE_WORDS) || [];
    }

    /**
     * お気に入りをトグル
     */
    static toggleFavorite(wordId) {
        const favorites = this.getFavoriteWords();
        const index = favorites.indexOf(wordId);
        if (index > -1) {
            favorites.splice(index, 1);
        } else {
            favorites.push(wordId);
        }
        this.set(CONFIG.STORAGE_KEYS.FAVORITE_WORDS, JSON.stringify(favorites));
        return !favorites.includes(wordId);
    }

    /**
     * 間違えた単語を取得
     */
    static getWrongWords() {
        return this.get(CONFIG.STORAGE_KEYS.WRONG_WORDS) || [];
    }

    /**
     * 単語を間違えにマーク
     */
    static markAsWrong(wordId) {
        const wrong = this.getWrongWords();
        // 重複を防ぎつつ追加
        if (!wrong.includes(wordId)) {
            wrong.push(wordId);
        }
        this.set(CONFIG.STORAGE_KEYS.WRONG_WORDS, JSON.stringify(wrong));
        
        // 単語統計も更新
        this.updateWordStats(wordId, false);
    }

    /**
     * 単語統計を更新
     */
    static updateWordStats(wordId, isCorrect) {
        const stats = this.get(CONFIG.STORAGE_KEYS.WORD_STATS) || {};
        
        if (!stats[wordId]) {
            stats[wordId] = {
                correct: 0,
                wrong: 0,
                total: 0,
                lastReviewed: null
            };
        }

        stats[wordId].total++;
        stats[wordId].lastReviewed = new Date().toISOString();
        
        if (isCorrect) {
            stats[wordId].correct++;
        } else {
            stats[wordId].wrong++;
        }

        this.set(CONFIG.STORAGE_KEYS.WORD_STATS, JSON.stringify(stats));
    }

    /**
     * 学習履歴を追加
     */
    static addHistoryEntry(sessionData) {
        const history = this.get(CONFIG.STORAGE_KEYS.HISTORY) || [];
        const today = new Date().toISOString().split('T')[0];
        
        // 今日の既存エントリを探す
        let todayEntry = history.find(h => h.date === today);
        
        if (todayEntry) {
            todayEntry.questions += sessionData.questions;
            todayEntry.correct += sessionData.correct;
            todayEntry.wrong += sessionData.wrong;
            todayEntry.time += sessionData.time;
        } else {
            history.push({
                date: today,
                questions: sessionData.questions,
                correct: sessionData.correct,
                wrong: sessionData.wrong,
                time: sessionData.time
            });
        }

        // 最新 30 日分を保持
        history.sort((a, b) => new Date(b.date) - new Date(a.date));
        history.splice(30);

        this.set(CONFIG.STORAGE_KEYS.HISTORY, JSON.stringify(history));
    }

    /**
     * 今日の目標を取得
     */
    static getDailyGoal() {
        return this.get(CONFIG.STORAGE_KEYS.DAILY_GOAL) || { count: 50, accuracy: 90 };
    }

    /**
     * 今日の目標を設定
     */
    static setDailyGoal(count, accuracy) {
        this.set(CONFIG.STORAGE_KEYS.DAILY_GOAL, JSON.stringify({ count, accuracy }));
    }

    /**
     * 今日の学習進捗を取得
     */
    static getTodayProgress() {
        const history = this.get(CONFIG.STORAGE_KEYS.HISTORY) || [];
        const today = new Date().toISOString().split('T')[0];
        const todayEntry = history.find(h => h.date === today);
        
        return todayEntry || { questions: 0, correct: 0, wrong: 0, time: 0 };
    }
}

// ============================================
// UI 操作クラス
// ============================================

class UIManager {
    /**
     * ページ遷移
     */
    static navigateTo(pageId) {
        const pages = document.querySelectorAll('.page');
        pages.forEach(page => page.classList.remove('active'));
        
        const targetPage = document.getElementById(`${pageId}Page`);
        if (targetPage) {
            targetPage.classList.add('active');
        }

        AppState.currentPage = pageId;

        // ナビゲーションのアクティブ状態を更新
        const navLinks = document.querySelectorAll('.main-nav a');
        navLinks.forEach(link => {
            link.classList.toggle('active', link.dataset.page === pageId);
        });

        // ページ固有の初期化
        this.initializePage(pageId);
    }

    /**
     * ページ固有の初期化処理
     */
    static initializePage(pageId) {
        switch (pageId) {
            case 'home':
                HomeManager.render();
                break;
            case 'list':
                ListManager.render();
                break;
            case 'stats':
                StatsManager.render();
                break;
            case 'settings':
                SettingsManager.loadSettings();
                break;
        }
    }

    /**
     * テーマ切替
     */
    static toggleTheme() {
        document.body.classList.toggle('dark-mode');
        const isDark = document.body.classList.contains('dark-mode');
        localStorage.setItem('flashcard_theme', isDark ? 'dark' : 'light');
    }

    /**
     * テームをロード
     */
    static loadTheme() {
        const theme = localStorage.getItem('flashcard_theme');
        if (theme === 'dark') {
            document.body.classList.add('dark-mode');
        }
    }

    /**
     * トースト通知を表示
     */
    static showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('toast-show');
        }, 10);

        setTimeout(() => {
            toast.classList.remove('toast-show');
            setTimeout(() => toast.remove(), 300);
        }, 2000);
    }
}

// ============================================
// ホーム画面管理
// ============================================

const HomeManager = {
    /**
     * ホーム画面を描画
     */
    render() {
        this.renderLessonSelection();
        this.renderTodayGoal();
        this.setupEventListeners();
    },

    /**
     * Lesson 選択 UI を描画
     */
    renderLessonSelection() {
        const container = document.getElementById('lessonContainer');
        container.innerHTML = '';

        CONFIG.LESSONS.forEach(lesson => {
            const lessonDiv = document.createElement('div');
            lessonDiv.className = 'lesson-item';
            
            let partsHtml = '';
            for (let part = 1; part <= CONFIG.PARTS_PER_LESSON; part++) {
                const partId = `lesson${lesson}_part${part}`;
                const isSelected = AppState.settings.selectedParts.includes(partId);
                
                partsHtml += `
                    <label class="checkbox-label">
                        <input type="checkbox" 
                               data-lesson="${lesson}" 
                               data-part="${part}"
                               ${isSelected ? 'checked' : ''}>
                        <span>Part${part}</span>
                    </label>
                `;
            }

            lessonDiv.innerHTML = `
                <h4>Lesson${lesson}</h4>
                <div class="parts-grid">
                    ${partsHtml}
                </div>
            `;

            container.appendChild(lessonDiv);
        });

        // チェックボックスの状態を復元
        this.restoreSelectionState();
    },

    /**
     * 今日の目標表示を更新
     */
    renderTodayGoal() {
        const goal = DataManager.getDailyGoal();
        const progress = DataManager.getTodayProgress();
        
        document.getElementById('dailyGoalCount').value = goal.count;
        document.getElementById('dailyGoalAccuracy').value = goal.accuracy;

        const percentage = Math.min(100, (progress.questions / goal.count) * 100);
        document.getElementById('goalProgressBar').style.width = `${percentage}%`;
        document.getElementById('goalProgressText').textContent = 
            `${progress.questions} / ${goal.count}問 (${Math.round(percentage)}%)`;
    },

    /**
     * 選択状態を復元
     */
    restoreSelectionState() {
        const checkboxes = document.querySelectorAll('#lessonContainer input[type="checkbox"]');
        checkboxes.forEach(cb => {
            const partId = `lesson${cb.dataset.lesson}_part${cb.dataset.part}`;
            cb.checked = AppState.settings.selectedParts.includes(partId);
        });

        // 全体選択の復元
        document.getElementById('selectAllLesson3').checked = 
            AppState.settings.selectedLessons.includes(3);
        document.getElementById('selectAllLesson4').checked = 
            AppState.settings.selectedLessons.includes(4);
        document.getElementById('selectAllLessons').checked = 
            AppState.settings.selectedLessons.includes('all');
    },

    /**
     * イベントリスナーを設定
     */
    setupEventListeners() {
        // Part 選択チェックボックス
        document.querySelectorAll('#lessonContainer input[type="checkbox"]').forEach(cb => {
            cb.addEventListener('change', () => this.handlePartSelection(cb));
        });

        // 全体選択チェックボックス
        document.getElementById('selectAllLesson3').addEventListener('change', (e) => {
            this.handleSelectAll(3, e.target.checked);
        });
        document.getElementById('selectAllLesson4').addEventListener('change', (e) => {
            this.handleSelectAll(4, e.target.checked);
        });
        document.getElementById('selectAllLessons').addEventListener('change', (e) => {
            this.handleSelectAll('all', e.target.checked);
        });

        // 今日の目標入力
        document.getElementById('dailyGoalCount').addEventListener('change', (e) => {
            this.updateDailyGoal();
        });
        document.getElementById('dailyGoalAccuracy').addEventListener('change', (e) => {
            this.updateDailyGoal();
        });

        // クイックスタートボタン
        document.getElementById('quickReview').addEventListener('click', () => {
            AppState.settings.learningTarget = 'difficult';
            UIManager.navigateTo('settings');
        });
        document.getElementById('quickWrong').addEventListener('click', () => {
            AppState.settings.learningTarget = 'wrong';
            UIManager.navigateTo('settings');
        });
        document.getElementById('quickFavorites').addEventListener('click', () => {
            AppState.settings.learningTarget = 'favorites';
            UIManager.navigateTo('settings');
        });
        document.getElementById('quickRandom').addEventListener('click', () => {
            AppState.settings.learningTarget = 'all';
            AppState.settings.questionOrder = 'random';
            AppState.settings.selectedLessons = ['all'];
            UIManager.navigateTo('settings');
        });
    },

    /**
     * Part 選択処理
     */
    handlePartSelection(checkbox) {
        const partId = `lesson${checkbox.dataset.lesson}_part${checkbox.dataset.part}`;
        const index = AppState.settings.selectedParts.indexOf(partId);

        if (checkbox.checked && index === -1) {
            AppState.settings.selectedParts.push(partId);
        } else if (!checkbox.checked && index > -1) {
            AppState.settings.selectedParts.splice(index, 1);
        }
    },

    /**
     * 全体選択処理
     */
    handleSelectAll(lesson, isChecked) {
        if (isChecked) {
            if (lesson === 'all') {
                AppState.settings.selectedLessons = ['all'];
                CONFIG.LESSONS.forEach(l => {
                    for (let p = 1; p <= CONFIG.PARTS_PER_LESSON; p++) {
                        const partId = `lesson${l}_part${p}`;
                        if (!AppState.settings.selectedParts.includes(partId)) {
                            AppState.settings.selectedParts.push(partId);
                        }
                    }
                });
            } else {
                if (!AppState.settings.selectedLessons.includes(lesson)) {
                    AppState.settings.selectedLessons.push(lesson);
                }
                for (let p = 1; p <= CONFIG.PARTS_PER_LESSON; p++) {
                    const partId = `lesson${lesson}_part${p}`;
                    if (!AppState.settings.selectedParts.includes(partId)) {
                        AppState.settings.selectedParts.push(partId);
                    }
                }
            }
        } else {
            if (lesson === 'all') {
                AppState.settings.selectedLessons = [];
                AppState.settings.selectedParts = [];
            } else {
                const index = AppState.settings.selectedLessons.indexOf(lesson);
                if (index > -1) {
                    AppState.settings.selectedLessons.splice(index, 1);
                }
                for (let p = 1; p <= CONFIG.PARTS_PER_LESSON; p++) {
                    const partId = `lesson${lesson}_part${p}`;
                    const partIndex = AppState.settings.selectedParts.indexOf(partId);
                    if (partIndex > -1) {
                        AppState.settings.selectedParts.splice(partIndex, 1);
                    }
                }
            }
        }

        this.renderLessonSelection();
    },

    /**
     * 今日の目標を更新
     */
    updateDailyGoal() {
        const count = parseInt(document.getElementById('dailyGoalCount').value) || 50;
        const accuracy = parseInt(document.getElementById('dailyGoalAccuracy').value) || 90;
        DataManager.setDailyGoal(count, accuracy);
        this.renderTodayGoal();
    }
};

// ============================================
// 設定画面管理
// ============================================

const SettingsManager = {
    /**
     * 設定を読み込んで表示
     */
    loadSettings() {
        // 問題の向き
        document.querySelector(`input[name="questionDirection"][value="${AppState.settings.questionDirection}"]`).checked = true;
        
        // 出題順
        document.querySelector(`input[name="questionOrder"][value="${AppState.settings.questionOrder}"]`).checked = true;
        
        // 学習対象
        document.querySelector(`input[name="learningTarget"][value="${AppState.settings.learningTarget}"]`).checked = true;
        
        // タイピングモード
        document.getElementById('typingModeToggle').checked = AppState.settings.typingMode;
        
        // 自動再生
        document.querySelector(`input[name="autoPlay"][value="${AppState.settings.autoPlay}"]`).checked = true;

        this.setupEventListeners();
    },

    /**
     * イベントリスナーを設定
     */
    setupEventListeners() {
        // 問題の向き
        document.querySelectorAll('input[name="questionDirection"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                AppState.settings.questionDirection = e.target.value;
            });
        });

        // 出題順
        document.querySelectorAll('input[name="questionOrder"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                AppState.settings.questionOrder = e.target.value;
            });
        });

        // 学習対象
        document.querySelectorAll('input[name="learningTarget"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                AppState.settings.learningTarget = e.target.value;
            });
        });

        // タイピングモード
        document.getElementById('typingModeToggle').addEventListener('change', (e) => {
            AppState.settings.typingMode = e.target.checked;
        });

        // 自動再生
        document.querySelectorAll('input[name="autoPlay"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                AppState.settings.autoPlay = e.target.value;
            });
        });

        // 学習開始ボタン
        document.getElementById('startLearning').addEventListener('click', () => {
            this.startLearning();
        });
    },

    /**
     * 学習を開始
     */
    async startLearning() {
        const words = await DataManager.loadWordData();
        let filteredWords = this.filterWords(words);

        if (filteredWords.length === 0) {
            UIManager.showToast('該当する単語がありません', 'error');
            return;
        }

        // 出題順の設定
        if (AppState.settings.questionOrder === 'random') {
            filteredWords = this.shuffleArray(filteredWords);
        }

        AppState.learningWords = filteredWords;
        AppState.currentIndex = 0;
        AppState.sessionResults = {
            remembered: 0,
            wrong: 0,
            startTime: new Date(),
            endTime: null
        };

        UIManager.navigateTo('flashcard');
        FlashcardManager.showCard(0);
    },

    /**
     * 単語をフィルタリング
     */
    filterWords(words) {
        let filtered = [...words];

        // Lesson/Part でフィルタ
        if (AppState.settings.selectedParts.length > 0) {
            filtered = filtered.filter(word => {
                const partId = `lesson${word.lesson}_part${word.part}`;
                return AppState.settings.selectedParts.includes(partId);
            });
        }

        // 学習対象でフィルタ
        switch (AppState.settings.learningTarget) {
            case 'unlearned':
                const learned = DataManager.getLearnedWords();
                filtered = filtered.filter(word => {
                    const wordId = DataManager.generateWordId(word);
                    return !learned.includes(wordId);
                });
                break;
            case 'difficult':
                const difficult = DataManager.getDifficultWords();
                filtered = filtered.filter(word => {
                    const wordId = DataManager.generateWordId(word);
                    return difficult.includes(wordId);
                });
                break;
            case 'favorites':
                const favorites = DataManager.getFavoriteWords();
                filtered = filtered.filter(word => {
                    const wordId = DataManager.generateWordId(word);
                    return favorites.includes(wordId);
                });
                break;
            case 'wrong':
                const wrong = DataManager.getWrongWords();
                filtered = filtered.filter(word => {
                    const wordId = DataManager.generateWordId(word);
                    return wrong.includes(wordId);
                });
                break;
        }

        return filtered;
    },

    /**
     * 配列をシャッフル（Fisher-Yates アルゴリズム）
     */
    shuffleArray(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }
};

// ============================================
// フラッシュカード管理
// ============================================

const FlashcardManager = {
    /**
     * カードを表示
     */
    showCard(index) {
        const word = AppState.learningWords[index];
        if (!word) return;

        const direction = AppState.settings.questionDirection;
        let questionType; // 'enToJa' または 'jaToEn'
        let questionText, answerText;

        // 問題の向きを決定
        if (direction === 'random') {
            questionType = Math.random() > 0.5 ? 'enToJa' : 'jaToEn';
        } else {
            questionType = direction;
        }

        // 問題文と答えを設定
        if (questionType === 'enToJa') {
            // 英語→日本語：表に英語、裏に日本語
            questionText = word.english;
            answerText = word.japanese;
        } else {
            // 日本語→英語：表に日本語、裏に英語
            questionText = word.japanese;
            answerText = word.english;
        }

        // カードの内容を更新（ここで明示的に代入）
        const cardQuestionEl = document.getElementById('cardQuestion');
        const cardAnswerEl = document.getElementById('cardAnswer');
        
        cardQuestionEl.textContent = questionText;
        cardAnswerEl.textContent = answerText;
        
        // カードを裏返す前の状態にリセット
        AppState.cardFlipped = false;
        document.getElementById('flashcard').classList.remove('flipped');

        // タイピング入力の表示制御
        const typingContainer = document.getElementById('typingInputContainer');
        if (AppState.settings.typingMode && questionType === 'jaToEn') {
            typingContainer.classList.remove('hidden');
            document.getElementById('typingInput').value = '';
            document.getElementById('typingInput').focus();
        } else {
            typingContainer.classList.add('hidden');
        }

        // 結果表示をクリア
        document.getElementById('typingResult').classList.add('hidden');

        // 統計情報を更新
        this.updateStats();
        this.updateProgressBar();

        // 自動再生の処理
        this.setupAutoPlay();
    },

    /**
     * カードを裏返す
     */
    flipCard() {
        if (AppState.cardFlipped) return;
        
        AppState.cardFlipped = true;
        document.getElementById('flashcard').classList.add('flipped');

        // 自動再生がオンの場合、次のカードへ
        const autoPlayInterval = CONFIG.AUTO_PLAY_INTERVALS[AppState.settings.autoPlay];
        if (autoPlayInterval > 0) {
            AppState.autoPlayTimer = setTimeout(() => {
                this.nextCard();
            }, autoPlayInterval);
        }
    },

    /**
     * 次のカードへ
     */
    nextCard() {
        if (AppState.autoPlayTimer) {
            clearTimeout(AppState.autoPlayTimer);
            AppState.autoPlayTimer = null;
        }

        if (AppState.currentIndex < AppState.learningWords.length - 1) {
            AppState.currentIndex++;
            this.showCard(AppState.currentIndex);
        } else {
            this.finishSession();
        }
    },

    /**
     * 前のカードへ
     */
    prevCard() {
        if (AppState.currentIndex > 0) {
            AppState.currentIndex--;
            this.showCard(AppState.currentIndex);
        }
    },

    /**
     * 「覚えた」処理
     */
    markRemembered() {
        const word = AppState.learningWords[AppState.currentIndex];
        const wordId = DataManager.generateWordId(word);
        
        DataManager.markAsLearned(wordId);
        DataManager.removeFromDifficult(wordId);
        DataManager.updateWordStats(wordId, true);
        
        AppState.sessionResults.remembered++;
        
        this.nextCard();
    },

    /**
     * 「まだ覚えていない」処理
     */
    markForgot() {
        const word = AppState.learningWords[AppState.currentIndex];
        const wordId = DataManager.generateWordId(word);
        
        DataManager.markAsDifficult(wordId);
        DataManager.markAsWrong(wordId);
        
        AppState.sessionResults.wrong++;
        
        this.nextCard();
    },

    /**
     * 統計情報を更新
     */
    updateStats() {
        const total = AppState.learningWords.length;
        const current = AppState.currentIndex + 1;
        const answered = AppState.sessionResults.remembered + AppState.sessionResults.wrong;
        const accuracy = answered > 0 
            ? Math.round((AppState.sessionResults.remembered / answered) * 100) 
            : 0;

        document.getElementById('currentQuestionNum').textContent = current;
        document.getElementById('totalQuestions').textContent = total;
        document.getElementById('currentAccuracy').textContent = accuracy;
    },

    /**
     * 進捗バーを更新
     */
    updateProgressBar() {
        const progress = ((AppState.currentIndex + 1) / AppState.learningWords.length) * 100;
        document.getElementById('flashcardProgressBar').style.width = `${progress}%`;
    },

    /**
     * 自動再生を設定
     */
    setupAutoPlay() {
        if (AppState.autoPlayTimer) {
            clearTimeout(AppState.autoPlayTimer);
            AppState.autoPlayTimer = null;
        }
    },

    /**
     * セッションを終了
     */
    finishSession() {
        AppState.sessionResults.endTime = new Date();
        
        // 学習履歴を保存
        const duration = Math.round((AppState.sessionResults.endTime - AppState.sessionResults.startTime) / 1000);
        const totalAnswered = AppState.sessionResults.remembered + AppState.sessionResults.wrong;
        
        DataManager.addHistoryEntry({
            questions: totalAnswered,
            correct: AppState.sessionResults.remembered,
            wrong: AppState.sessionResults.wrong,
            time: duration
        });

        // 結果画面へ遷移
        ResultManager.show();
    },

    /**
     * タイピング回答をチェック
     */
    checkTypingAnswer() {
        const input = document.getElementById('typingInput').value.trim();
        const word = AppState.learningWords[AppState.currentIndex];
        
        // 大文字小文字を無視して比較
        const isCorrect = input.toLowerCase() === word.english.toLowerCase();
        
        const resultDiv = document.getElementById('typingResult');
        resultDiv.textContent = isCorrect ? '正解！' : `不正解... 正解：${word.english}`;
        resultDiv.className = `typing-result ${isCorrect ? 'correct' : 'incorrect'}`;
        resultDiv.classList.remove('hidden');

        return isCorrect;
    }
};

// ============================================
// 結果画面管理
// ============================================

const ResultManager = {
    /**
     * 結果画面を表示
     */
    show() {
        const results = AppState.sessionResults;
        const totalAnswered = results.remembered + results.wrong;
        const accuracy = totalAnswered > 0 
            ? Math.round((results.remembered / totalAnswered) * 100) 
            : 0;
        const duration = results.endTime - results.startTime;
        const minutes = Math.floor(duration / 60000);
        const seconds = Math.floor((duration % 60000) / 1000);

        document.getElementById('resultAccuracy').textContent = `${accuracy}%`;
        document.getElementById('resultRemembered').textContent = results.remembered;
        document.getElementById('resultWrong').textContent = results.wrong;
        document.getElementById('resultTime').textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;

        this.setupEventListeners();
        UIManager.navigateTo('result');
    },

    /**
     * イベントリスナーを設定
     */
    setupEventListeners() {
        document.getElementById('reviewWrong').onclick = () => {
            AppState.settings.learningTarget = 'wrong';
            UIManager.navigateTo('settings');
        };
        document.getElementById('reviewDifficult').onclick = () => {
            AppState.settings.learningTarget = 'difficult';
            UIManager.navigateTo('settings');
        };
        document.getElementById('reviewAll').onclick = () => {
            UIManager.navigateTo('settings');
        };
        document.getElementById('backToHomeFromResult').onclick = () => {
            UIManager.navigateTo('home');
        };
    }
};

// ============================================
// 単語一覧画面管理
// ============================================

const ListManager = {
    /**
     * 一覧画面を描画
     */
    async render() {
        const words = await DataManager.loadWordData();
        this.renderTable(words);
        this.setupEventListeners();
    },

    /**
     * テーブルを描画
     */
    renderTable(words) {
        const tbody = document.getElementById('wordTableBody');
        const learned = DataManager.getLearnedWords();
        const difficult = DataManager.getDifficultWords();
        const favorites = DataManager.getFavoriteWords();

        tbody.innerHTML = words.map(word => {
            const wordId = DataManager.generateWordId(word);
            const isLearned = learned.includes(wordId);
            const isDifficult = difficult.includes(wordId);
            const isFavorite = favorites.includes(wordId);
            
            let statusClass = 'status-unlearned';
            let statusText = '未学習';
            if (isLearned) {
                statusClass = 'status-learned';
                statusText = '覚えた';
            } else if (isDifficult) {
                statusClass = 'status-difficult';
                statusText = '苦手';
            }

            return `
                <tr>
                    <td>${word.english}</td>
                    <td>${word.japanese}</td>
                    <td>Lesson${word.lesson}</td>
                    <td>Part${word.part}</td>
                    <td><span class="status-badge ${statusClass}">${statusText}</span></td>
                    <td class="actions">
                        <button class="btn-icon favorite-btn ${isFavorite ? 'active' : ''}" 
                                data-word-id="${wordId}" title="お気に入り">⭐</button>
                        <button class="btn-icon difficult-btn ${isDifficult ? 'active' : ''}" 
                                data-word-id="${wordId}" title="苦手登録">😓</button>
                    </td>
                </tr>
            `;
        }).join('');

        // ボタンイベントを設定
        tbody.querySelectorAll('.favorite-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.toggleFavorite(e.target.dataset.wordId));
        });
        tbody.querySelectorAll('.difficult-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.toggleDifficult(e.target.dataset.wordId));
        });
    },

    /**
     * イベントリスナーを設定
     */
    setupEventListeners() {
        // 検索入力
        document.getElementById('searchInput').addEventListener('input', (e) => {
            this.filterTable(e.target.value);
        });

        // 検索タイプ変更
        document.getElementById('searchType').addEventListener('change', () => {
            const query = document.getElementById('searchInput').value;
            this.filterTable(query);
        });

        // フィルタチェックボックス
        ['filterUnlearned', 'filterDifficult', 'filterFavorites', 'filterLearned'].forEach(id => {
            document.getElementById(id).addEventListener('change', () => {
                this.applyFilters();
            });
        });
    },

    /**
     * テーブルをフィルタ
     */
    filterTable(query) {
        const searchType = document.getElementById('searchType').value;
        const rows = document.querySelectorAll('#wordTableBody tr');

        rows.forEach(row => {
            const english = row.cells[0].textContent.toLowerCase();
            const japanese = row.cells[1].textContent.toLowerCase();
            let match = false;

            if (searchType === 'all') {
                match = english.includes(query.toLowerCase()) || japanese.includes(query.toLowerCase());
            } else if (searchType === 'english') {
                match = english.includes(query.toLowerCase());
            } else if (searchType === 'japanese') {
                match = japanese.includes(query.toLowerCase());
            }

            row.style.display = match ? '' : 'none';
        });
    },

    /**
     * フィルタを適用
     */
    applyFilters() {
        const showUnlearned = document.getElementById('filterUnlearned').checked;
        const showDifficult = document.getElementById('filterDifficult').checked;
        const showFavorites = document.getElementById('filterFavorites').checked;
        const showLearned = document.getElementById('filterLearned').checked;

        const learned = DataManager.getLearnedWords();
        const difficult = DataManager.getDifficultWords();
        const favorites = DataManager.getFavoriteWords();

        const rows = document.querySelectorAll('#wordTableBody tr');

        rows.forEach(row => {
            const wordId = row.querySelector('.favorite-btn').dataset.wordId;
            const isLearned = learned.includes(wordId);
            const isDifficult = difficult.includes(wordId);
            const isFavorite = favorites.includes(wordId);
            const isUnlearned = !isLearned;

            let show = true;
            
            const hasActiveFilter = showUnlearned || showDifficult || showFavorites || showLearned;
            
            if (hasActiveFilter) {
                show = (showUnlearned && isUnlearned) ||
                       (showDifficult && isDifficult) ||
                       (showFavorites && isFavorite) ||
                       (showLearned && isLearned);
            }

            row.style.display = show ? '' : 'none';
        });
    },

    /**
     * お気に入りをトグル
     */
    toggleFavorite(wordId) {
        const isRemoved = DataManager.toggleFavorite(wordId);
        UIManager.showToast(isRemoved ? 'お気に入りを解除しました' : 'お気に入りに登録しました');
        this.render(DataManager.get(CONFIG.STORAGE_KEYS.WORD_DATA));
    },

    /**
     * 苦手をトグル
     */
    toggleDifficult(wordId) {
        const difficult = DataManager.getDifficultWords();
        const index = difficult.indexOf(wordId);
        
        if (index > -1) {
            DataManager.removeFromDifficult(wordId);
            UIManager.showToast('苦手を解除しました');
        } else {
            DataManager.markAsDifficult(wordId);
            UIManager.showToast('苦手として登録しました');
        }
        
        this.render(DataManager.get(CONFIG.STORAGE_KEYS.WORD_DATA));
    }
};

// ============================================
// 統計画面管理
// ============================================

const StatsManager = {
    /**
     * 統計画面を描画
     */
    async render() {
        const words = await DataManager.loadWordData();
        this.renderOverview(words);
        this.renderRanking();
        this.renderLessonStats(words);
        this.renderHistoryChart();
    },

    /**
     * 総合統計を描画
     */
    renderOverview(words) {
        const learned = DataManager.getLearnedWords();
        const difficult = DataManager.getDifficultWords();
        const favorites = DataManager.getFavoriteWords();
        const wordStats = DataManager.get(CONFIG.STORAGE_KEYS.WORD_STATS) || {};

        const totalWords = words.length;
        const learnedCount = words.filter(w => learned.includes(DataManager.generateWordId(w))).length;
        const unlearnedCount = totalWords - learnedCount;
        const difficultCount = words.filter(w => difficult.includes(DataManager.generateWordId(w))).length;
        const favoritesCount = words.filter(w => favorites.includes(DataManager.generateWordId(w))).length;

        // 総合正答率を計算
        let totalCorrect = 0;
        let totalAttempts = 0;
        Object.values(wordStats).forEach(stats => {
            totalCorrect += stats.correct;
            totalAttempts += stats.total;
        });
        const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

        document.getElementById('statTotalWords').textContent = totalWords;
        document.getElementById('statLearned').textContent = learnedCount;
        document.getElementById('statUnlearned').textContent = unlearnedCount;
        document.getElementById('statDifficult').textContent = difficultCount;
        document.getElementById('statFavorites').textContent = favoritesCount;
        document.getElementById('statAccuracy').textContent = `${accuracy}%`;
    },

    /**
     * 苦手ランキングを描画
     */
    renderRanking() {
        const wordStats = DataManager.get(CONFIG.STORAGE_KEYS.WORD_STATS) || {};
        const words = DataManager.get(CONFIG.STORAGE_KEYS.WORD_DATA) || [];

        // 間違え回数でソート
        const ranked = Object.entries(wordStats)
            .filter(([_, stats]) => stats.wrong > 0)
            .sort((a, b) => b[1].wrong - a[1].wrong)
            .slice(0, 10);

        const rankingList = document.getElementById('difficultyRanking');
        
        if (ranked.length === 0) {
            rankingList.innerHTML = '<li class="no-data">まだ苦手な単語はありません</li>';
            return;
        }

        rankingList.innerHTML = ranked.map(([wordId, stats]) => {
            const word = words.find(w => DataManager.generateWordId(w) === wordId);
            return `
                <li>
                    <span class="rank-word">${word ? word.english : wordId}</span>
                    <span class="rank-count">${stats.wrong}回間違え</span>
                </li>
            `;
        }).join('');
    },

    /**
     * Lesson 別統計を描画
     */
    renderLessonStats(words) {
        const wordStats = DataManager.get(CONFIG.STORAGE_KEYS.WORD_STATS) || {};
        const container = document.getElementById('lessonStats');

        const lessonStats = {};
        
        CONFIG.LESSONS.forEach(lesson => {
            lessonStats[lesson] = { correct: 0, total: 0 };
            
            words.filter(w => w.lesson === lesson).forEach(word => {
                const wordId = DataManager.generateWordId(word);
                const stats = wordStats[wordId];
                if (stats) {
                    lessonStats[lesson].correct += stats.correct;
                    lessonStats[lesson].total += stats.total;
                }
            });
        });

        container.innerHTML = Object.entries(lessonStats).map(([lesson, stats]) => {
            const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
            return `
                <div class="lesson-stat-item">
                    <span>Lesson${lesson}</span>
                    <div class="mini-progress-bar">
                        <div class="progress-fill" style="width: ${accuracy}%"></div>
                    </div>
                    <span>${accuracy}%</span>
                </div>
            `;
        }).join('');
    },

    /**
     * 学習履歴グラフを描画（簡易版）
     */
    renderHistoryChart() {
        const history = DataManager.get(CONFIG.STORAGE_KEYS.HISTORY) || [];
        const canvas = document.getElementById('historyChart');
        const ctx = canvas.getContext('2d');

        // キャンバスをクリア
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (history.length === 0) {
            ctx.fillStyle = '#666';
            ctx.font = '14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('学習履歴はまだありません', canvas.width / 2, canvas.height / 2);
            return;
        }

        // 最新の 7 日分を表示
        const recentHistory = history.slice(0, 7).reverse();
        
        const maxQuestions = Math.max(...recentHistory.map(h => h.questions), 1);
        const barWidth = (canvas.width - 60) / recentHistory.length;
        const chartHeight = canvas.height - 40;

        // グリッド線を描画
        ctx.strokeStyle = '#ddd';
        ctx.beginPath();
        for (let i = 0; i <= 4; i++) {
            const y = 10 + (chartHeight / 4) * i;
            ctx.moveTo(50, y);
            ctx.lineTo(canvas.width - 10, y);
        }
        ctx.stroke();

        // バーを描画
        recentHistory.forEach((entry, index) => {
            const barHeight = (entry.questions / maxQuestions) * chartHeight;
            const x = 50 + index * barWidth + 5;
            const y = 10 + chartHeight - barHeight;

            // バー
            ctx.fillStyle = '#4f46e5';
            ctx.fillRect(x, y, barWidth - 10, barHeight);

            // 日付ラベル
            ctx.fillStyle = '#666';
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(entry.date.slice(5), x + (barWidth - 10) / 2, canvas.height - 5);

            // 値ラベル
            ctx.fillStyle = '#333';
            ctx.fillText(entry.questions.toString(), x + (barWidth - 10) / 2, y - 5);
        });

        // Y 軸ラベル
        ctx.fillStyle = '#666';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(maxQuestions.toString(), 45, 15);
        ctx.fillText('0', 45, canvas.height - 25);
    }
};

// ============================================
// サービスワーカー登録（PWA 対応）
// ============================================

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').then(registration => {
            console.log('ServiceWorker registration successful');
        }).catch(err => {
            console.log('ServiceWorker registration failed: ', err);
        });
    });
}

// ============================================
// アプリケーション初期化
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
    // テーマをロード
    UIManager.loadTheme();

    // テーマ切替ボタン
    document.getElementById('themeToggle').addEventListener('click', () => {
        UIManager.toggleTheme();
    });

    // メニューボタン（モバイル用）
    document.getElementById('menuBtn').addEventListener('click', () => {
        document.getElementById('mainNav').classList.toggle('mobile-open');
    });

    // ナビゲーションリンク
    document.querySelectorAll('.main-nav a').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = e.target.dataset.page;
            if (page) {
                UIManager.navigateTo(page);
                document.getElementById('mainNav').classList.remove('mobile-open');
            }
        });
    });

    // フラッシュカードクリックで答え表示
    document.getElementById('flashcard').addEventListener('click', () => {
        if (AppState.currentPage === 'flashcard') {
            FlashcardManager.flipCard();
        }
    });

    // 回答ボタン
    document.getElementById('btnRemembered').addEventListener('click', () => {
        FlashcardManager.markRemembered();
    });
    document.getElementById('btnForgot').addEventListener('click', () => {
        FlashcardManager.markForgot();
    });

    // ナビゲーションボタン
    document.getElementById('btnPrev').addEventListener('click', () => {
        FlashcardManager.prevCard();
    });
    document.getElementById('btnNext').addEventListener('click', () => {
        FlashcardManager.nextCard();
    });

    // ホームに戻るボタン
    document.getElementById('backToHome').addEventListener('click', () => {
        UIManager.navigateTo('home');
    });

    // タイピング入力エンターキー
    document.getElementById('typingInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            FlashcardManager.checkTypingAnswer();
        }
    });

    // キーボードショートカット
    document.addEventListener('keydown', (e) => {
        if (AppState.currentPage !== 'flashcard') return;

        switch (e.key) {
            case ' ':
                e.preventDefault();
                FlashcardManager.flipCard();
                break;
            case 'ArrowLeft':
                FlashcardManager.prevCard();
                break;
            case 'ArrowRight':
                FlashcardManager.nextCard();
                break;
            case '1':
                FlashcardManager.markRemembered();
                break;
            case '2':
                FlashcardManager.markForgot();
                break;
        }
    });

    // 初期データをロード
    await DataManager.loadWordData();

    // ホーム画面を表示
    UIManager.navigateTo('home');

    console.log('英単語フラッシュカードアプリを起動しました');
});
