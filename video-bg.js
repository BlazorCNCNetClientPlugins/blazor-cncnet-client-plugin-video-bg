// 视频背景插件：读 video-bg.ini → 在内容之下铺一层循环播放的视频
// 由宿主插件机制以 <script defer> 注入（纯资源插件，无程序集）。
// 关键约束：游戏内容服务器不支持查询串（?v= 会 404），刷新缓存只能用 fetch 的 cache 选项。
(function () {
    'use strict';

    if (window.videoBg) return;

    const SCRIPT_NAME = 'video-bg.js';
    const INI_NAME = 'video-bg.ini';

    /** ini 缺省值：全部与 video-bg.ini 中的默认一致，ini 不存在时仍能跑起来 */
    const DEFAULTS = {
        file: 'background.mp4',
        fit: 'cover',
        position: 'center',
        opacity: 1,
        blur: 0,
        playbackRate: 1,
        fade: 600,
        muted: true,
        loop: true,
        autoplay: true,
        pauseOnHidden: true,
        overlay: '',
        overlayOpacity: 0,
        hideHostBackground: true
    };

    /* ── 插件目录（相对脚本自身的 URL，兼容任意安装路径） ───────────── */
    function resolveBase() {
        const self = document.currentScript
            || Array.from(document.scripts).reverse().find(s => (s.src || '').indexOf(SCRIPT_NAME) >= 0);
        try {
            return new URL('.', self && self.src ? self.src : location.href);
        } catch {
            return new URL('./', location.href);
        }
    }

    const BASE = resolveBase();

    /* ── 极简 INI 解析（节内的键同时以 "节.键" 的形式登记） ──────────── */
    function parseIni(text) {
        const map = {};
        let section = '';
        for (const raw of text.split(/\r?\n/)) {
            const line = raw.trim();
            if (!line || line[0] === ';' || line[0] === '#') continue;
            const header = /^\[(.+?)\]$/.exec(line);
            if (header) {
                section = header[1].trim().toLowerCase();
                continue;
            }
            const eq = line.indexOf('=');
            if (eq <= 0) continue;
            const key = line.slice(0, eq).trim().toLowerCase();
            const value = line.slice(eq + 1).trim();
            map[key] = value;
            if (section) map[section + '.' + key] = value;
        }
        return map;
    }

    function readString(map, key, fallback) {
        const value = map[key];
        return value === undefined || value === '' ? fallback : value;
    }

    function readNumber(map, key, fallback) {
        const value = parseFloat(map[key]);
        return Number.isFinite(value) ? value : fallback;
    }

    function readBool(map, key, fallback) {
        const value = (map[key] || '').toLowerCase();
        if (!value) return fallback;
        return value === '1' || value === 'true' || value === 'yes' || value === 'on';
    }

    function readSettings(map) {
        return {
            file: readString(map, 'video.file', readString(map, 'file', DEFAULTS.file)),
            fit: readString(map, 'video.fit', DEFAULTS.fit).toLowerCase(),
            position: readString(map, 'video.position', DEFAULTS.position),
            opacity: Math.min(1, Math.max(0, readNumber(map, 'video.opacity', DEFAULTS.opacity))),
            blur: Math.max(0, readNumber(map, 'video.blur', DEFAULTS.blur)),
            playbackRate: Math.min(4, Math.max(0.25, readNumber(map, 'video.playbackrate', DEFAULTS.playbackRate))),
            fade: Math.max(0, readNumber(map, 'video.fade', DEFAULTS.fade)),
            muted: readBool(map, 'playback.muted', readBool(map, 'muted', DEFAULTS.muted)),
            loop: readBool(map, 'playback.loop', readBool(map, 'loop', DEFAULTS.loop)),
            autoplay: readBool(map, 'playback.autoplay', readBool(map, 'autoplay', DEFAULTS.autoplay)),
            pauseOnHidden: readBool(map, 'playback.pauseonhidden', readBool(map, 'pauseonhidden', DEFAULTS.pauseOnHidden)),
            overlay: readString(map, 'style.overlay', readString(map, 'overlay', DEFAULTS.overlay)),
            overlayOpacity: Math.min(1, Math.max(0, readNumber(map, 'style.overlayopacity', readNumber(map, 'overlayopacity', DEFAULTS.overlayOpacity)))),
            hideHostBackground: readBool(map, 'style.hidehostbackground', readBool(map, 'hidehostbackground', DEFAULTS.hideHostBackground))
        };
    }

    /* ── 视频层 ─────────────────────────────────────────────────────── */
    let layer = null;
    let video = null;
    let tint = null;
    let current = null;

    function ensureDom() {
        if (layer && layer.isConnected) return;

        layer = document.createElement('div');
        layer.className = 'vb-bg';

        video = document.createElement('video');
        video.className = 'vb-video';
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.preload = 'auto';
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('error', onFailed);

        tint = document.createElement('div');
        tint.className = 'vb-tint';

        layer.append(video, tint);
        document.body.appendChild(layer);
    }

    function onReady() {
        if (!current || !layer) return;
        layer.classList.add('vb-ready');
        if (current.playbackRate !== 1) {
            try { video.playbackRate = current.playbackRate; } catch { /* 不支持变速时忽略 */ }
        }
    }

    function onFailed() {
        const error = video && video.error;
        console.warn('[video-bg] 视频加载失败：' + (current ? current.file : '') +
            (error ? '（code ' + error.code + '）' : ''));
        teardown();
    }

    function apply(settings) {
        document.documentElement.classList.toggle('vb-hide-host', settings.hideHostBackground);

        // 淡入时长与目标透明度交给 CSS 变量，避免每次切换主题都写内联过渡
        layer.style.transitionDuration = settings.fade + 'ms';
        layer.style.setProperty('--vb-opacity', String(settings.opacity));

        video.style.objectFit = settings.fit;
        video.style.objectPosition = settings.position;
        video.style.filter = settings.blur > 0 ? 'blur(' + settings.blur + 'px)' : '';
        // 模糊时轻微放大，避免边缘出现透明缝隙
        video.style.transform = settings.blur > 0 ? 'scale(1.04)' : '';

        video.muted = settings.muted;
        video.loop = settings.loop;
        video.autoplay = settings.autoplay;

        if (settings.overlay && settings.overlayOpacity > 0) {
            tint.style.display = 'block';
            tint.style.background = settings.overlay;
            tint.style.opacity = String(settings.overlayOpacity);
        } else {
            tint.style.display = 'none';
        }
    }

    function play() {
        if (!video || !video.src) return;
        const started = video.play();
        if (started && typeof started.catch === 'function') {
            started.catch(err => console.warn('[video-bg] 视频播放被浏览器拒绝：' + (err && err.name)));
        }
    }

    function pause() {
        if (video) video.pause();
    }

    function teardown() {
        if (layer) layer.remove();
        if (video) {
            try { video.pause(); } catch { /* 忽略 */ }
            video.removeAttribute('src');
            video.load();
        }
        layer = video = tint = null;
        document.documentElement.classList.remove('vb-hide-host');
    }

    function mount() {
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', mount, { once: true });
            return;
        }

        ensureDom();
        apply(current);

        const url = /^(https?:|data:|blob:)/i.test(current.file)
            ? current.file
            : new URL(current.file, BASE).href;
        if (video.getAttribute('src') !== url) {
            layer.classList.remove('vb-ready');
            video.src = url;
            video.load();
        }
        if (current.autoplay) play();
    }

    async function load() {
        let text = '';
        try {
            const response = await fetch(new URL(INI_NAME, BASE).href, { cache: 'no-store' });
            if (!response.ok) throw new Error('HTTP ' + response.status);
            text = await response.text();
        } catch (err) {
            // ini 缺失时用默认值兜底，插件仍能工作（默认找同目录 background.mp4）
            console.warn('[video-bg] 读取 ' + INI_NAME + ' 失败，改用默认配置：', err);
        }
        current = readSettings(parseIni(text));
        mount();
    }

    document.addEventListener('visibilitychange', () => {
        if (!video || !current || !current.pauseOnHidden) return;
        if (document.hidden) pause();
        else if (current.autoplay) play();
    });

    /**
     * 调试接口（DevTools 控制台）：
     *   window.videoBg.reload()   重新读取 ini 并重建视频层
     *   window.videoBg.pause() / play()
     *   window.videoBg.isActive() 视频是否已就绪
     *   window.videoBg.config()   当前生效的配置
     */
    window.videoBg = {
        reload: () => { teardown(); return load(); },
        pause,
        play,
        isActive: () => !!(layer && layer.classList.contains('vb-ready')),
        config: () => current
    };

    load();
})();
