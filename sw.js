/**
 * サービスワーカー（PWA 対応）
 * オフラインでも利用可能なキャッシュ戦略を実装
 */

const CACHE_NAME = 'flashcard-cache-v1';

// キャッシュするリソース
const ASSETS_TO_CACHE = [
    '/',
    '/index.html',
    '/css/styles.css',
    '/js/app.js',
    '/manifest.json'
];

// インストールイベント：リソースをキャッシュ
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('Opening cache');
            return cache.addAll(ASSETS_TO_CACHE).catch(err => {
                console.warn('Failed to cache some assets:', err);
            });
        })
    );
    // 新しいサービスワーカーがすぐにアクティブになるように
    self.skipWaiting();
});

// アクティベートイベント：古いキャッシュを削除
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        console.log('Deleting old cache:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
    // クライアントの制御を即座に開始
    self.clients.claim();
});

// フェッチイベント：ネットワーク優先、失敗時はキャッシュ
self.addEventListener('fetch', (event) => {
    // JSON データファイルはネットワーク優先
    if (event.request.url.includes('/data/')) {
        event.respondWith(
            fetch(event.request).then((response) => {
                // レスポンスをクローンしてキャッシュにも保存
                const responseClone = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                    cache.put(event.request, responseClone);
                });
                return response;
            }).catch(() => {
                // ネットワーク失敗時はキャッシュから返す
                return caches.match(event.request);
            })
        );
        return;
    }

    // その他のリソースはキャッシュファースト
    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            if (cachedResponse) {
                return cachedResponse;
            }
            return fetch(event.request).then((response) => {
                // 成功したレスポンスのみキャッシュ
                if (!response || response.status !== 200 || response.type !== 'basic') {
                    return response;
                }
                const responseClone = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                    cache.put(event.request, responseClone);
                });
                return response;
            });
        }).catch(() => {
            // オフライン時のフォールバック
            if (event.request.mode === 'navigate') {
                return caches.match('/index.html');
            }
        })
    );
});
