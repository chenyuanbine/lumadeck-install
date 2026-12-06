/* ========================================
   LumaDeck — 交互脚本
   ======================================== */

(function () {
    'use strict';

    // DOM 元素
    const splash = document.getElementById('splash');
    const mainContent = document.getElementById('mainContent');
    const navbar = document.getElementById('navbar');
    const backToTop = document.getElementById('backToTop');
    const ctaForm = document.getElementById('ctaForm');

    /* ---------- 启动动画（纯动画，不走加载进度） ---------- */
    function initSplash() {
        if (!splash) return;

        // 从浏览器缓存恢复时可能残留 hidden / visible 状态，这里强制复位
        splash.classList.remove('hidden');
        if (mainContent) mainContent.classList.remove('visible');

        // 圆环 0.5s 开始绘制、1.5s 画完，再停 1.5s 后淡出
        const RING_DONE = 2000;
        const HOLD = 1500;
        const DURATION = RING_DONE + HOLD;

        let finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            splash.classList.add('hidden');
            if (mainContent) mainContent.classList.add('visible');

            // 启动页淡出后，再开始首屏动画
            setTimeout(() => {
                initTextAnimation();
                initScrollReveal();
                startContentAnimations();
            }, 350);
        }

        // 兜底：计时器被系统节流或页面卡顿时也保证进入主页
        const failsafe = setTimeout(finish, DURATION + 2500);
        setTimeout(() => {
            clearTimeout(failsafe);
            finish();
        }, DURATION);

        // 后退/前进从缓存恢复时不再重播启动动画
        window.addEventListener('pageshow', (event) => {
            if (!event.persisted) return;
            clearTimeout(failsafe);
            splash.classList.add('hidden');
            if (mainContent) mainContent.classList.add('visible');
        });
    }

    // 缓动函数
    function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
    }

    /* ---------- 主内容动画触发 ---------- */
    function startContentAnimations() {
        // 首屏已进入视口的元素依次出现
        document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale').forEach((el, i) => {
            const rect = el.getBoundingClientRect();
            if (rect.top < window.innerHeight && !el.classList.contains('visible')) {
                setTimeout(() => {
                    el.classList.add('visible');
                }, i * 80);
            }
        });

        // 启动数字计数
        initCounters();
    }

    /* ---------- 滚动触发动画 (IntersectionObserver) ---------- */
    function initScrollReveal() {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                    
                    // 如果是数字统计元素，启动计数
                    if (entry.target.querySelector('.stat-num')) {
                        const nums = entry.target.querySelectorAll('.stat-num');
                        nums.forEach(n => animateCounter(n));
                    }
                    
                    // 停止观察已完成的元素
                    observer.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.15,
            rootMargin: '0px 0px -50px 0px'
        });

        document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale').forEach(el => {
            observer.observe(el);
        });
    }

    /* ---------- 数字计数动画 ---------- */
    function animateCounter(el) {
        const target = parseFloat(el.dataset.target);
        const duration = 2000;
        const startTime = performance.now();
        const isDecimal = target % 1 !== 0;

        function update(now) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = easeOutCubic(progress);
            const current = eased * target;

            el.textContent = isDecimal 
                ? current.toFixed(1) 
                : Math.floor(current).toLocaleString();

            if (progress < 1) {
                requestAnimationFrame(update);
            } else {
                el.textContent = isDecimal 
                    ? target.toFixed(1) 
                    : target.toLocaleString();
            }
        }

        requestAnimationFrame(update);
    }

    function initCounters() {
        const counters = document.querySelectorAll('.stat-num');
        counters.forEach(c => {
            // 只处理还没开始过的
            if (!c.dataset.counted) {
                c.dataset.counted = 'true';
                animateCounter(c);
            }
        });
    }

    /* ---------- 导航栏滚动效果 ---------- */
    function initNavbarScroll() {
        let lastScroll = 0;

        window.addEventListener('scroll', () => {
            const currentScroll = window.scrollY;

            // 背景变化
            if (currentScroll > 50) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }

            // 链接激活状态
            updateActiveNavLink();

            // 回到顶部按钮
            if (currentScroll > 400) {
                backToTop.classList.add('visible');
            } else {
                backToTop.classList.remove('visible');
            }

            lastScroll = currentScroll;
        }, { passive: true });
    }

    /* ---------- 导航激活状态 ---------- */
    function updateActiveNavLink() {
        const sections = document.querySelectorAll('section[id]');
        const navLinks = document.querySelectorAll('.nav-link');
        const scrollY = window.scrollY + 150;

        sections.forEach(section => {
            const top = section.offsetTop;
            const height = section.offsetHeight;
            const id = section.getAttribute('id');

            if (scrollY >= top && scrollY < top + height) {
                navLinks.forEach(link => {
                    link.classList.remove('active');
                    if (link.getAttribute('href') === '#' + id) {
                        link.classList.add('active');
                    }
                });
            }
        });
    }

    /* ---------- 回到顶部 ---------- */
    function initBackToTop() {
        backToTop.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }

    /* ---------- 3D 卡片倾斜效果 ---------- */
    function initCardTilt() {
        const cards = document.querySelectorAll('[data-tilt]');

        cards.forEach(card => {
            card.addEventListener('mousemove', (e) => {
                const rect = card.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const centerX = rect.width / 2;
                const centerY = rect.height / 2;

                // 更新 CSS 变量用于光晕效果
                card.style.setProperty('--mouse-x', x + 'px');
                card.style.setProperty('--mouse-y', y + 'px');

                // 轻微的倾斜（仅桌面端）
                if (window.innerWidth > 768) {
                    const rotateX = (y - centerY) / 20;
                    const rotateY = (centerX - x) / 20;
                    card.style.transform = `translateY(-6px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
                }
            });

            card.addEventListener('mouseleave', () => {
                card.style.transform = '';
            });
        });
    }

    /* ---------- CTA 表单交互 ---------- */
    function initCtaForm() {
        if (!ctaForm) return;

        ctaForm.addEventListener('submit', (e) => {
            e.preventDefault();
            
            const btn = ctaForm.querySelector('button');
            const originalText = btn.innerHTML;
            
            // 加载状态
            btn.innerHTML = '<svg class="spinner" viewBox="0 0 24 24" fill="none" style="width:18px;height:18px;animation:spin 1s linear infinite"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" opacity="0.25"/><path d="M4 12a8 8 0 018-8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
            btn.disabled = true;

            setTimeout(() => {
                // 成功状态
                btn.innerHTML = '<svg viewBox="0 0 20 20" fill="currentColor" style="width:18px;height:18px"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg><span>已发送!</span>';
                btn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
                
                setTimeout(() => {
                    // 重置
                    ctaForm.reset();
                    btn.innerHTML = originalText;
                    btn.disabled = false;
                    btn.style.background = '';
                }, 2000);
            }, 1200);
        });

        // 添加 spinner 动画样式
        const style = document.createElement('style');
        style.textContent = `@keyframes spin { to { transform: rotate(360deg); } }`;
        document.head.appendChild(style);
    }

    /* ---------- 平滑锚点滚动 ---------- */
    function initSmoothScroll() {
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', function (e) {
                const href = this.getAttribute('href');
                if (href === '#') {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                }
                
                const target = document.querySelector(href);
                if (target) {
                    e.preventDefault();
                    window.scrollTo({ top: target.offsetTop, behavior: 'smooth' });
                }
            });
        });
    }

    /* ---------- 鼠标跟随光晕效果 ---------- */
    function initCursorGlow() {
        // 创建光晕元素
        const glow = document.createElement('div');
        glow.style.cssText = `
            position: fixed;
            width: 400px;
            height: 400px;
            border-radius: 50%;
            background: radial-gradient(circle, rgba(59, 130, 246, 0.06), transparent 70%);
            pointer-events: none;
            transform: translate(-50%, -50%);
            z-index: 1;
            transition: opacity 0.3s ease;
            opacity: 0;
            mix-blend-mode: screen;
        `;
        document.body.appendChild(glow);

        let mouseX = 0, mouseY = 0;
        let glowX = 0, glowY = 0;

        document.addEventListener('mousemove', (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;
            glow.style.opacity = '1';
        });

        document.addEventListener('mouseleave', () => {
            glow.style.opacity = '0';
        });

        function animate() {
            // 平滑跟随
            glowX += (mouseX - glowX) * 0.08;
            glowY += (mouseY - glowY) * 0.08;
            glow.style.left = glowX + 'px';
            glow.style.top = glowY + 'px';
            requestAnimationFrame(animate);
        }

        // 仅在桌面端启用
        if (window.innerWidth > 768) {
            animate();
        }

        window.addEventListener('resize', () => {
            if (window.innerWidth > 768 && glowX === 0) {
                animate();
            }
        });
    }

    /* ---------- Hero 区域视差效果 ---------- */
    function initParallax() {
        const heroContent = document.querySelector('.hero-content');
        const stars2 = document.querySelector('.stars-2');
        const stars3 = document.querySelector('.stars-3');

        if (!heroContent) return;

        window.addEventListener('scroll', () => {
            const scrollY = window.scrollY;
            const heroHeight = document.querySelector('.hero').offsetHeight;

            if (scrollY < heroHeight) {
                const opacity = 1 - (scrollY / heroHeight) * 1.5;
                heroContent.style.opacity = Math.max(opacity, 0);
                heroContent.style.transform = `translateY(${scrollY * 0.3}px)`;

                // 星空视差
                if (stars2) stars2.style.transform = `translateY(${scrollY * 0.1}px)`;
                if (stars3) stars3.style.transform = `translateY(${scrollY * 0.05}px)`;
            }
        }, { passive: true });
    }

    /* ---------- 打字机效果 (Hero Title) ---------- */
    function initTextAnimation() {
        const heroTitle = document.querySelector('.hero-title');
        if (!heroTitle || heroTitle.dataset.typed === '1') return;
        heroTitle.dataset.typed = '1';

        let chars;

        if (heroTitle.querySelector('.char')) {
            // 页面曾被保存过 DOM：复用已有字符，重置状态
            chars = Array.from(heroTitle.querySelectorAll('.char'));
            heroTitle.querySelectorAll('.type-caret').forEach(el => el.remove());
            chars.forEach(el => {
                el.classList.remove('typed');
                el.style.animation = 'none';
                el.style.animationDelay = '';
            });
        } else {
            // 按 HTML 标签切分，标签原样保留，只拆分文本节点
            const tokens = heroTitle.innerHTML.split(/(<[^>]+>)/g).filter(Boolean);
            let html = '';

            tokens.forEach(token => {
                if (token.startsWith('<')) {
                    html += token;
                    return;
                }

                // 连续空白折叠并去掉首尾空白
                const text = token.replace(/\s+/g, ' ').trim();
                [...text].forEach(char => {
                    html += char === ' '
                        ? '<span class="char char-space">&nbsp;</span>'
                        : `<span class="char">${char}</span>`;
                });
            });

            heroTitle.innerHTML = html;
            chars = Array.from(heroTitle.querySelectorAll('.char'));
        }

        // 闪烁光标
        const caret = document.createElement('span');
        caret.className = 'type-caret';
        caret.setAttribute('aria-hidden', 'true');

        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (reduceMotion) {
            chars.forEach(el => el.classList.add('typed'));
            return;
        }

        // 光标先停在第一个字符前
        if (chars[0]) {
            chars[0].before(caret);
        } else {
            heroTitle.appendChild(caret);
        }

        // 逐字打出
        let i = 0;
        function typeNext() {
            if (i >= chars.length) return;

            const el = chars[i];
            el.classList.add('typed');
            el.after(caret); // 光标跟随到刚打出的字符后
            i++;

            const isSpace = el.classList.contains('char-space');
            setTimeout(typeNext, isSpace ? 180 : 110);
        }

        setTimeout(typeNext, 300);
    }

    /* ---------- 导航下载按钮：首屏下载键滚出视口后再出现 ---------- */
    function initNavCta() {
        const navCta = document.querySelector('.nav-cta');
        const heroDownload = document.querySelector('.hero-actions .btn-primary');
        if (!navCta || !heroDownload || !('IntersectionObserver' in window)) return;

        const observer = new IntersectionObserver(([entry]) => {
            navCta.classList.toggle('is-hidden', entry.isIntersecting);
        }, { threshold: 0 });

        observer.observe(heroDownload);
    }

    /* ---------- 国际化（中 / 英） ---------- */
    const I18N = {
        zh: {
            'nav.home': '首页', 'nav.features': '特性', 'nav.showcase': '界面', 'nav.download': '下载',
            'nav.cta': '立即下载', 'nav.menu': '菜单', 'nav.language': '语言',
            'nav.preview': '预览',
            'nav.moreWorks': '进入作者主页',
            'backToTop': '回到顶部',
            'hero.badge': 'v1.0.11 正式发布 · Windows x64',
            'hero.title': '把<span class="gradient-text">整个游戏库</span><br>收进一块 Deck',
            'hero.desc': 'LumaDeck 是一款为 Windows 打造的原生游戏启动器。自动扫描 Steam、Epic 与注册表里的游戏，以卡片形式集中呈现；点一下直接启动，也可以抽一张牌，让 Deck 决定今晚玩什么。',
            'hero.download': '立即下载', 'hero.feedback': '问题反馈',
            'features.tag': '核心特性',
            'features.title': '为启动而生的<span class="gradient-text">桌面体验</span>',
            'features.desc': '不做商店，不塞广告，只把「打开游戏」这件事做到极致',
            'features.01.title': '游戏库聚合', 'features.01.desc': '自动扫描 Steam、Epic 与系统注册表，把散落在各处的游戏收进同一面 Deck',
            'features.02.title': '桌面 Reveal', 'features.02.desc': '从桌面快捷方式直接展开 Deck，卡片以转场动画滑入，开场不再是黑屏等待',
            'features.03.title': '原生轻量', 'features.03.desc': '基于 .NET 8 WPF 构建，内置运行时，解压即用；无账号、无广告、无后台驻留',
            'showcase.tag': '界面与动效',
            'showcase.title': '每一处细节都<span class="gradient-text">为启动服务</span>',
            'showcase.desc': '翻页、抽牌与启动三段动效各自独立播放，全程不缩放真实窗口',
            'showcase.01.title': '翻页转场', 'showcase.01.desc': '整窗画面在桌面上横向压扁再展开，独立覆盖层播放，消除缩放真实窗口带来的卡顿',
            'showcase.02.title': '抽牌转盘', 'showcase.02.desc': '776×268 长条窗口浮现在屏幕正中，卡片平移到停，扫一眼就能选定要玩的游戏',
            'showcase.03.title': '随机启动', 'showcase.03.desc': '抽到的卡片带着启动提示平移滑入，交给 Deck 决定今晚玩什么',
            'preview.tag': '动效预览',
            'preview.title': '实机动效，<span class="gradient-text">在这里重放</span>',
            'preview.desc': '按 v1.0.11 的真实节奏复刻：桌面唤出 → 整窗翻页 → 抽牌转盘 → 随机启动',
            'preview.all': '完整流程',
            'preview.draw': '抽牌转盘', 'preview.flip': '翻页转场', 'preview.launch': '随机启动',
            'preview.launching': '启动中…',
            'preview.step.idle': '点「完整流程」看一遍全部动效',
            'preview.step.reveal': '① 桌面唤出 Deck 窗口',
            'preview.step.flip': '② 整窗横向压扁再展开，翻到下一页',
            'preview.step.draw': '③ 776×268 转盘淡入放大，卡片平移到停',
            'preview.step.launch': '④ 抽到的卡片放大淡出，交给游戏',
            'preview.step.done': '播放完毕，可重复点播',
            'fb.close': '关闭反馈面板', 'fb.category': '反馈类型', 'fb.title': '问题反馈',
            'fb.desc': '遇到 Bug 或有新想法？告诉我们，帮助 LumaDeck 变得更好。',
            'fb.cat.bug': 'Bug 反馈', 'fb.cat.idea': '功能建议', 'fb.cat.other': '其他',
            'fb.msg.placeholder': '描述一下你遇到的问题或想法…',
            'fb.email.placeholder': '邮箱（可选，方便回复你）',
            'fb.attach': '添加附件', 'fb.attach.note': '截图 / 日志 / 压缩包 · 最多 3 个 · 单个 ≤ 2MB',
            'fb.submit': '提交反馈',
            'fb.success.title': '反馈已收到', 'fb.success.desc': '感谢你的反馈，我们会尽快处理并回复。', 'fb.success.done': '完成',
            'fb.attachRemove': '移除附件',
            'fb.status.minLen': '请至少填写 5 个字符',
            'fb.status.emailInvalid': '邮箱格式不正确',
            'fb.status.submitFail': '提交失败，请稍后重试',
            'fb.status.network': '网络异常，请稍后重试',
            'fb.status.maxFiles': '最多上传 {n} 个附件',
            'fb.status.fileTooBig': '「{name}」超过 2MB',
        },
        en: {
            'nav.home': 'Home', 'nav.features': 'Features', 'nav.showcase': 'Interface', 'nav.download': 'Download',
            'nav.cta': 'Download', 'nav.menu': 'Menu', 'nav.language': 'Language',
            'nav.preview': 'Preview',
            'nav.moreWorks': "Visit author's homepage",
            'backToTop': 'Back to top',
            'hero.badge': 'v1.0.11 Released · Windows x64',
            'hero.title': 'Put your entire game library<br>into one <span class="gradient-text">Deck</span>',
            'hero.desc': 'LumaDeck is a native game launcher built for Windows. It auto-scans games from Steam, Epic and the registry, presents them as cards, and launches with a single click — or draws a card and lets the Deck pick your next game.',
            'hero.download': 'Download', 'hero.feedback': 'Feedback',
            'features.tag': 'Core Features',
            'features.title': 'A <span class="gradient-text">desktop experience</span> built for launching',
            'features.desc': 'No store, no ads — just the best way to open your games.',
            'features.01.title': 'Library Aggregation', 'features.01.desc': 'Auto-scans Steam, Epic and the system registry, gathering games scattered everywhere into a single Deck.',
            'features.02.title': 'Desktop Reveal', 'features.02.desc': 'Expand Deck straight from a desktop shortcut; cards slide in with a transition, so no more black-screen waiting.',
            'features.03.title': 'Native & Lightweight', 'features.03.desc': 'Built on .NET 8 WPF with a bundled runtime — unzip and run; no account, no ads, no background process.',
            'showcase.tag': 'Interface & Motion',
            'showcase.title': 'Every detail <span class="gradient-text">serves the launch</span>',
            'showcase.desc': 'Page flips, card draws and launches each animate on their own — the real window is never scaled.',
            'showcase.01.title': 'Page-Turn Overlay', 'showcase.01.desc': 'The whole window squashes horizontally and unfolds again on an independent overlay, removing the stutter of scaling real windows.',
            'showcase.02.title': 'Draw Carousel', 'showcase.02.desc': 'A fixed 776×268 strip window fades in at the center of the screen; cards glide to a stop so you can pick at a glance.',
            'showcase.03.title': 'Random Launch', 'showcase.03.desc': 'The drawn card slides in with the launch prompt, letting the Deck decide what you play tonight.',
            'preview.tag': 'Motion Preview',
            'preview.title': 'Real transitions, <span class="gradient-text">replayed here</span>',
            'preview.desc': 'Replicating the v1.0.11 timing: desktop reveal → full-window flip → card draw → random launch',
            'preview.all': 'Full sequence',
            'preview.draw': 'Draw Carousel', 'preview.flip': 'Page Flip', 'preview.launch': 'Random Launch',
            'preview.launching': 'Launching…',
            'preview.step.idle': 'Press “Full sequence” to watch everything',
            'preview.step.reveal': '① Deck window revealed on the desktop',
            'preview.step.flip': '② The whole window squashes flat and unfolds to the next page',
            'preview.step.draw': '③ The 776×268 strip fades in and cards glide to a stop',
            'preview.step.launch': '④ The drawn card scales up and fades out into the game',
            'preview.step.done': 'Done — replay any time',
            'fb.close': 'Close feedback panel', 'fb.category': 'Feedback type', 'fb.title': 'Feedback',
            'fb.desc': 'Found a bug or have an idea? Tell us and help make LumaDeck better.',
            'fb.cat.bug': 'Bug Report', 'fb.cat.idea': 'Feature Request', 'fb.cat.other': 'Other',
            'fb.msg.placeholder': 'Describe the issue or your idea…',
            'fb.email.placeholder': 'Email (optional, so we can reply)',
            'fb.attach': 'Add attachment', 'fb.attach.note': 'Screenshots / logs / archives · up to 3 · each ≤ 2MB',
            'fb.submit': 'Submit',
            'fb.success.title': 'Feedback received', 'fb.success.desc': 'Thanks for your feedback. We will review it and get back to you soon.', 'fb.success.done': 'Done',
            'fb.attachRemove': 'Remove attachment',
            'fb.status.minLen': 'Please enter at least 5 characters',
            'fb.status.emailInvalid': 'Invalid email address',
            'fb.status.submitFail': 'Submission failed, please try again later',
            'fb.status.network': 'Network error, please try again later',
            'fb.status.maxFiles': 'You can upload up to {n} attachments',
            'fb.status.fileTooBig': '“{name}” exceeds 2MB',
        },
    };

    // 反馈按钮动画用的词（按语言）
    const FB_ANIM = {
        zh: { entry: '问题反馈', submit: '提交反馈', done: '成功', pinyin: 'tijiao', zhWord: ['提', '交'] },
        en: { entry: 'Feedback', submit: 'Submit', done: 'Success' },
    };

    const HTML_KEYS = new Set(['hero.title', 'features.title', 'showcase.title', 'preview.title']);
    let currentLang = 'zh';

    function t(key, vars) {
        let val = (I18N[currentLang] && I18N[currentLang][key]) || key;
        if (vars) {
            Object.keys(vars).forEach((k) => { val = val.replace(new RegExp(`\\{${k}\\}`, 'g'), vars[k]); });
        }
        return val;
    }

    function fbStr(key) {
        return FB_ANIM[currentLang][key];
    }

    function applyLang(lang) {
        if (!I18N[lang]) lang = 'zh';
        currentLang = lang;
        document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';

        document.querySelectorAll('[data-tr]').forEach((el) => {
            const key = el.getAttribute('data-tr');
            const val = I18N[lang][key];
            if (val === undefined) return;
            if (HTML_KEYS.has(key)) el.innerHTML = val;
            else el.textContent = val;
        });
        document.querySelectorAll('[data-tr-ph]').forEach((el) => {
            const key = el.getAttribute('data-tr-ph');
            if (I18N[lang][key] !== undefined) el.placeholder = I18N[lang][key];
        });
        document.querySelectorAll('[data-tr-aria]').forEach((el) => {
            const key = el.getAttribute('data-tr-aria');
            if (I18N[lang][key] !== undefined) el.setAttribute('aria-label', I18N[lang][key]);
        });

        document.querySelectorAll('.lang-btn').forEach((btn) => {
            const active = btn.dataset.lang === lang;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-checked', active ? 'true' : 'false');
        });

        try { localStorage.setItem('lumadeck-lang', lang); } catch (e) { /* ignore */ }
    }

    /* ---------- 右上角菜单（语言切换 / 作者作品） ---------- */
    function initNavMenu() {
        const menu = document.getElementById('navMenu');
        const trigger = document.getElementById('navMenuTrigger');
        if (!menu || !trigger) return;

        const setOpen = (open) => {
            menu.classList.toggle('is-open', open);
            trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        };

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            setOpen(!menu.classList.contains('is-open'));
        });
        document.addEventListener('click', (e) => {
            if (!menu.contains(e.target)) setOpen(false);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') setOpen(false);
        });

        document.querySelectorAll('.lang-btn').forEach((btn) => {
            btn.addEventListener('click', () => applyLang(btn.dataset.lang));
        });

        // 作品链接未填写真实地址前，避免打开空白新标签
        const worksLink = menu.querySelector('[data-replace-href]');
        if (worksLink) {
            worksLink.addEventListener('click', (e) => {
                if (worksLink.getAttribute('href') === '#') e.preventDefault();
            });
        }
    }

    function initI18n() {
        let saved = 'zh';
        try { saved = localStorage.getItem('lumadeck-lang') || 'zh'; } catch (e) { /* ignore */ }
        applyLang(I18N[saved] ? saved : 'zh');
    }

    /* ---------- 问题反馈 ---------- */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const motionReduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const measureCtx = document.createElement('canvas').getContext('2d');

function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
}

function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// 悬浮按钮：入口过渡与提交成功过渡共用
function createTransit(rect, html) {
    const overlay = document.createElement('div');
    overlay.className = 'transit-overlay';

    const btn = document.createElement('div');
    btn.className = 'transit-btn';
    btn.style.left = `${rect.left}px`;
    btn.style.top = `${rect.top}px`;
    btn.style.width = `${rect.width}px`;
    btn.style.height = `${rect.height}px`;
    btn.innerHTML = `<span class="transit-content">${html}</span>`;
    document.body.append(overlay, btn);

    return {
        overlay,
        btn,
        content: btn.querySelector('.transit-content'),
        set(content) { this.content.innerHTML = content; },
        place({ left, top, width, height }) {
            if (left !== undefined) btn.style.left = `${left}px`;
            if (top !== undefined) btn.style.top = `${top}px`;
            if (width !== undefined) btn.style.width = `${width}px`;
            if (height !== undefined) btn.style.height = `${height}px`;
        },
    };
}

function initFeedback() {
    const modal = document.getElementById('feedbackModal');
    const openBtn = document.getElementById('openFeedback');
    const closeBtn = document.getElementById('feedbackClose');
    const form = document.getElementById('feedbackForm');
    const success = document.getElementById('feedbackSuccess');
    const doneBtn = document.getElementById('feedbackDone');
    const messageEl = document.getElementById('feedbackMessage');
    const emailEl = document.getElementById('feedbackEmail');
    const countEl = document.getElementById('feedbackCount');
    const statusEl = document.getElementById('feedbackStatus');
    const indicator = document.getElementById('feedbackIndicator');
    const submitBtn = document.getElementById('feedbackSubmit');
    const fileInput = document.getElementById('feedbackFiles');
    const fileList = document.getElementById('feedbackAttachList');
    if (!modal || !openBtn || !form) return;

    const messageField = messageEl.closest('.feedback-field');
    const chips = Array.from(modal.querySelectorAll('.chip'));
    const panel = modal.querySelector('.feedback-panel');
    const MAX_FILES = 3;
    const MAX_FILE_SIZE = 2 * 1024 * 1024;
    let category = 'bug';
    let files = [];
    let busy = false;

    // 用提交按钮自身的字体/内边距/最小宽度量宽，保证过渡按钮与真实按钮尺寸一致
    function fitWidth(text, extra = 0) {
        const style = getComputedStyle(submitBtn);
        measureCtx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const textWidth = measureCtx.measureText(text).width
            + parseFloat(style.paddingLeft || 0)
            + parseFloat(style.paddingRight || 0)
            + parseFloat(style.borderLeftWidth || 0)
            + parseFloat(style.borderRightWidth || 0);
        const minWidth = parseFloat(style.minWidth || 0) || 0;
        return Math.ceil(Math.max(textWidth, minWidth) + extra);
    }

    function setStatus(text, isError) {
        statusEl.textContent = text || '';
        statusEl.classList.toggle('is-error', !!isError);
    }

    function setIndicator(state) {
        indicator.className = 'submit-indicator';
        if (state && state !== 'none') indicator.classList.add(`is-${state}`);
    }

    function openModal() {
        form.hidden = false;
        success.hidden = true;
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('feedback-open');
        setStatus('');
    }

    function closeModal() {
        modal.classList.remove('is-open', 'is-entering');
        modal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('feedback-open', 'is-submit-transit', 'is-feedback-transit');
        setIndicator('none');
        document.querySelectorAll('.transit-btn, .transit-overlay').forEach((el) => el.remove());
        submitBtn.style.opacity = '';
    }

    /* 附件 */
    function renderFiles() {
        fileList.innerHTML = files.map((file, index) => `
            <li class="attach-item">
                <span class="attach-name">${escapeHtml(file.name)}</span>
                <span class="attach-size">${formatSize(file.size)}</span>
                <button type="button" class="attach-remove" data-index="${index}" aria-label="${escapeHtml(t('fb.attachRemove'))}">×</button>
            </li>`).join('');
    }

    if (fileInput && fileList) {
        fileInput.addEventListener('change', () => {
            for (const file of Array.from(fileInput.files || [])) {
                if (files.length >= MAX_FILES) {
                    setStatus(t('fb.status.maxFiles', { n: MAX_FILES }), true);
                    break;
                }
                if (file.size > MAX_FILE_SIZE) {
                    setStatus(t('fb.status.fileTooBig', { name: file.name }), true);
                    continue;
                }
                if (files.some((item) => item.name === file.name && item.size === file.size)) continue;
                files.push(file);
            }
            fileInput.value = '';
            renderFiles();
        });

        fileList.addEventListener('click', (event) => {
            const remove = event.target.closest('.attach-remove');
            if (!remove) return;
            files.splice(Number(remove.dataset.index), 1);
            renderFiles();
        });
    }

    /* 进入反馈页的过渡：「问题反馈」直接移动到提交按钮位置 → 文字变形为「提交反馈」 */
    async function playEntry() {
        const rect = openBtn.getBoundingClientRect();
        if (motionReduce) {
            openModal();
            return;
        }

        document.body.classList.add('is-feedback-transit');
        const transit = createTransit(rect, fbStr('entry'));
        const { btn, overlay } = transit;

        await sleep(24);

        openModal();
        modal.classList.add('is-entering');
        submitBtn.scrollIntoView({ block: 'center' });

        // 面板已直接就位，按钮立刻滑向提交按钮，不再原地停顿
        const target = submitBtn.getBoundingClientRect();
        const targetStyle = getComputedStyle(submitBtn);
        btn.style.borderRadius = targetStyle.borderRadius;
        // 阴影同步为真实按钮，交接时视觉完全一致
        btn.style.boxShadow = targetStyle.boxShadow;
        overlay.style.opacity = '0';
        setTimeout(() => overlay.remove(), 420);
        document.body.classList.remove('is-feedback-transit');

        let width = fitWidth(fbStr('entry'));
        const placeAt = (nextWidth) => transit.place({
            left: target.right - nextWidth,
            top: target.top,
            width: nextWidth,
            height: target.height,
        });
        placeAt(width);

        // 等滑行结束（.transit-btn 的 left/top 过渡为 0.62s）
        await sleep(660);
        btn.classList.add('is-morphing');
        await sleep(120);

        // 1. 光标绝对定位在文字之间，不参与字符排版
        const typing = document.createElement('span');
        typing.className = 'transit-typing';
        const textEl = document.createElement('span');
        textEl.className = 'transit-morph';
        const caretEl = document.createElement('span');
        caretEl.className = 'transit-caret';
        typing.append(textEl, caretEl);
        transit.content.textContent = '';
        transit.content.append(typing);

        const anim = FB_ANIM[currentLang];
        const chars = Array.from(anim.entry);
        let caret = chars.length;

        function placeCaret(index) {
            const node = textEl.firstChild;
            if (!node) {
                caretEl.style.left = '0px';
                return;
            }
            const range = document.createRange();
            range.setStart(node, index);
            range.setEnd(node, index);
            const caretRect = range.getBoundingClientRect();
            const base = typing.getBoundingClientRect();
            caretEl.style.left = `${caretRect.left - base.left}px`;
        }

        function render(showCaret = true) {
            textEl.textContent = chars.join('');
            width = fitWidth(chars.join(''));
            placeAt(width);
            caretEl.style.opacity = showCaret ? '1' : '0';
            if (showCaret) placeCaret(caret);
        }

        render();
        await sleep(400);

        if (anim.pinyin) {
            // 中文：光标左移到「问题/反馈」之间，删「问题」→ 打拼音 → 变「提交」
            for (let i = 0; i < 2; i += 1) {
                caret -= 1;
                render();
                await sleep(240);
            }
            await sleep(320);
            for (let i = 0; i < 2; i += 1) {
                chars.splice(caret - 1, 1);
                caret -= 1;
                render();
                await sleep(120);
            }
            for (const char of anim.pinyin) {
                chars.splice(caret, 0, char);
                caret += 1;
                render();
                await sleep(80);
            }
            await sleep(240);
            chars.splice(0, anim.pinyin.length, ...anim.zhWord);
            caret = anim.zhWord.length;
            render();
            await sleep(180);
        } else {
            // 其它语言：逐字删掉原词，再打出目标词
            const total = chars.length;
            for (let i = 0; i < total; i += 1) {
                caret -= 1;
                chars.pop();
                render();
                await sleep(90);
            }
            await sleep(160);
            for (const char of anim.submit) {
                chars.push(char);
                caret += 1;
                render();
                await sleep(100);
            }
        }

        // 光标回到词的最右边停留片刻再消失
        while (caret < chars.length) {
            caret += 1;
            render();
            await sleep(200);
        }
        await sleep(450);
        caretEl.style.opacity = '0';

        // 5. 交接给真实提交按钮：同一帧内完成替换，避免透明度叠加造成闪烁
        submitBtn.style.transition = 'none';
        submitBtn.style.opacity = '1';
        modal.classList.remove('is-entering');
        btn.remove();
        requestAnimationFrame(() => {
            submitBtn.style.transition = '';
            submitBtn.style.opacity = '';
        });
    }

    /* 提交成功：按钮滑到中心、延长、右侧打出绿色「成功」 */
    async function playSubmitSuccess() {
        const rect = submitBtn.getBoundingClientRect();
        if (motionReduce) {
            form.hidden = true;
            success.hidden = false;
            form.reset();
            countEl.textContent = '0';
            return;
        }

        document.body.classList.add('is-submit-transit');
        submitBtn.style.opacity = '0';

        const transit = createTransit(rect, `<span class="submit-indicator is-check"></span><span>${escapeHtml(fbStr('submit'))}</span>`);
        const { btn } = transit;
        btn.classList.add('is-morphing');
        await sleep(30);

        const finalWidth = fitWidth(fbStr('submit') + fbStr('done'), 26);
        transit.place({
            left: window.innerWidth / 2 - finalWidth / 2,
            top: window.innerHeight / 2 - rect.height / 2,
            width: finalWidth,
            height: rect.height,
        });
        await sleep(620);

        let doneChars = '';
        for (const char of fbStr('done')) {
            doneChars += char;
            transit.set(`<span class="submit-indicator is-check"></span><span>${escapeHtml(fbStr('submit'))}<span class="transit-done">${escapeHtml(doneChars)}</span></span>`);
            await sleep(110);
        }
        await sleep(700);

        form.hidden = true;
        success.hidden = false;
        await sleep(80);

        btn.classList.add('is-leaving');
        document.body.classList.remove('is-submit-transit');
        await sleep(320);
        btn.remove();
        submitBtn.style.opacity = '';
        form.reset();
        countEl.textContent = '0';
        files = [];
        renderFiles();
    }

    openBtn.addEventListener('click', () => {
        if (busy || modal.classList.contains('is-open')) return;
        busy = true;
        playEntry().finally(() => { busy = false; });
    });

    closeBtn.addEventListener('click', closeModal);
    doneBtn.addEventListener('click', closeModal);
    modal.querySelector('[data-close-feedback]').addEventListener('click', closeModal);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
    });

    chips.forEach((chip) => {
        chip.addEventListener('click', () => {
            chips.forEach((item) => {
                item.classList.remove('is-active');
                item.setAttribute('aria-checked', 'false');
            });
            chip.classList.add('is-active');
            chip.setAttribute('aria-checked', 'true');
            category = chip.dataset.category;
        });
    });

    messageEl.addEventListener('input', () => {
        countEl.textContent = String(messageEl.value.length);
        if (messageEl.value.trim().length >= 5) messageField.classList.remove('is-invalid');
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (busy || modal.classList.contains('is-entering')) return;

        const message = messageEl.value.trim();
        const email = emailEl.value.trim();

        if (message.length < 5) {
            messageField.classList.remove('is-invalid');
            void messageField.offsetWidth;
            messageField.classList.add('is-invalid');
            setStatus(t('fb.status.minLen'), true);
            messageEl.focus();
            return;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setStatus(t('fb.status.emailInvalid'), true);
            emailEl.focus();
            return;
        }

        busy = true;
        submitBtn.disabled = true;
        setStatus('');
        setIndicator('spin');
        const spinStart = performance.now();

        const payload = new FormData();
        payload.append('category', category);
        payload.append('message', message);
        if (email) payload.append('email', email);
        payload.append('page', location.href);
        files.forEach((file) => payload.append('files', file, file.name));

        let ok = false;
        let errorText = '';

        try {
            const response = await fetch('/api/feedback', { method: 'POST', body: payload });
            const isJson = (response.headers.get('content-type') || '').includes('json');
            if (!isJson && (response.status === 404 || response.status === 501)) {
                // 纯静态预览环境没有 Worker 接口
                ok = true;
            } else {
                const data = await response.json().catch(() => ({}));
                ok = response.ok && data.ok;
                if (!ok) errorText = data.message || t('fb.status.submitFail');
            }
        } catch {
            errorText = t('fb.status.network');
        }

        submitBtn.disabled = false;

        // 加载环至少停留 0.65 秒，避免本地接口过快导致状态一闪而过
        const elapsed = performance.now() - spinStart;
        if (elapsed < 650) await sleep(650 - elapsed);

        if (!ok) {
            setIndicator('cross');
            setStatus(errorText, true);
            busy = false;
            setTimeout(() => setIndicator('none'), 1800);
            return;
        }

        setIndicator('check');
        await sleep(650);
        await playSubmitSuccess();
        setIndicator('none');
        busy = false;
    });

    // 面板关闭时把状态复位
    panel.addEventListener('transitionend', () => {
        if (!modal.classList.contains('is-open')) setIndicator('none');
    });
}

/* ---------- 下载地址跟随 Release ---------- */
    // 页面里写死的下载链接只是兜底：能连上 Worker 时以 /api/update 返回的
    // GitHub Release 地址为准，这样发新版只需改 GitHub，不用改 HTML。
    function initDownloadLinks() {
        const links = document.querySelectorAll('a[download]');
        if (!links.length) return;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);

        fetch('/api/update', { signal: controller.signal, headers: { accept: 'application/json' } })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data || !data.ok || typeof data.download !== 'string') return;
                const url = data.download.trim();
                if (!/^https?:\/\//.test(url)) return;

                links.forEach((a) => { a.href = url; });
                window.LUMADECK_LATEST = { version: data.version, download: url };
            })
            .catch(() => { /* 静态托管或离线：保留 HTML 中的默认链接 */ })
            .finally(() => clearTimeout(timer));
    }

/* ---------- 动效预览（实机演示） ---------- */
    // 按 v1.0.11 的真实节奏复刻：桌面唤出 → 整窗翻页 → 抽牌转盘 → 随机启动
    const DEMO_GAMES = [
        { name: '深空回声', tag: 'ECHO DEEP', g: 1 },
        { name: '霓虹漂移', tag: 'NEON DRIFT', g: 2 },
        { name: '雾港列车', tag: 'MIST LINE', g: 3 },
        { name: '像素远征', tag: 'PIXEL RUN', g: 4 },
        { name: '孤岛协议', tag: 'ISLE PACT', g: 5 },
        { name: '极夜信标', tag: 'NIGHT BEACON', g: 6 },
    ];

    function initPreview() {
        const screen = document.getElementById('demoScreen');
        const deck = document.getElementById('demoDeck');
        const grid = document.getElementById('demoGrid');
        const strip = document.getElementById('demoStrip');
        const track = document.getElementById('demoTrack');
        const toast = document.getElementById('demoToast');
        const ghost = document.getElementById('demoGhost');
        const stepEl = document.getElementById('demoStep');
        const buttons = Array.from(document.querySelectorAll('.preview-btn[data-demo]'));
        if (!screen || !deck || !grid || !strip || !track) return;

        // 两页卡片，翻页时切换
        const pageA = DEMO_GAMES.concat(DEMO_GAMES.slice(0, 2));
        const pageB = DEMO_GAMES.slice(2).concat(DEMO_GAMES.slice(0, 4));
        const cardHtml = (game, page) => `
            <article class="demo-card g${game.g}" data-page="${page}">
                <span class="demo-card-name">${game.name}</span>
            </article>`;
        grid.innerHTML = pageA.map((game) => cardHtml(game, 0)).join('')
            + pageB.map((game) => cardHtml(game, 1)).join('');
        track.innerHTML = DEMO_GAMES.map((game) => `
            <article class="demo-mini g${game.g}">
                <span class="demo-mini-name">${game.name}</span>
                <span class="demo-mini-tag">${game.tag}</span>
            </article>`).join('');

        const minis = Array.from(track.children);

        // 776×268 转盘按容器宽度等比缩放，保持真实比例
        const fitStrip = () => {
            // 转盘约为桌面宽度的 2/3，贴近 776×268 在真实屏幕上的占比
            const scale = Math.min(1, (screen.clientWidth * 0.68) / 776);
            strip.style.setProperty('--k', scale.toFixed(4));
        };
        fitStrip();
        window.addEventListener('resize', fitStrip);

        const stepSize = () => {
            const gap = parseFloat(getComputedStyle(track).columnGap) || 10;
            return minis[0].offsetWidth + gap;
        };

        let token = 0;
        const guard = (my) => { if (my !== token) throw new Error('cancel'); };
        const wait = async (ms, my) => { await sleep(ms); guard(my); };

        const setStep = (key) => { if (stepEl) stepEl.textContent = t(key); };
        const setActive = (name) => {
            buttons.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.demo === name));
        };

        function reset() {
            deck.classList.remove('is-live', 'is-flipping');
            strip.classList.remove('is-live');
            toast.classList.remove('is-visible');
            grid.classList.remove('is-page-b');
            ghost.className = 'demo-ghost';
            ghost.removeAttribute('style');
            track.style.transition = 'none';
            track.style.transform = 'translateX(0px)';
            void track.offsetWidth; // 强制回流，保证下一次过渡从起点开始
            track.style.transition = '';
            minis.forEach((mini) => mini.classList.remove('is-picked', 'is-dim'));
        }

        // 翻页：整窗压扁，压扁瞬间切到下一页，再展开
        async function flipPage(my) {
            setStep('preview.step.flip');
            deck.classList.add('is-flipping');
            await wait(330, my);
            grid.classList.toggle('is-page-b');
            await wait(470, my);
            deck.classList.remove('is-flipping');
        }

        // 抽牌：转盘淡入放大，卡片平移到随机一张停住
        async function drawCard(my) {
            setStep('preview.step.draw');
            const index = Math.floor(Math.random() * minis.length);
            minis.forEach((mini, i) => mini.classList.toggle('is-dim', i !== index));
            minis[index].classList.add('is-picked');
            strip.classList.add('is-live');
            await wait(140, my);
            track.style.transform = `translateX(${-index * stepSize()}px)`;
            await wait(1000, my);
            return index;
        }

        // 启动：卡片上浮放大，启动提示出现，随后淡出
        async function launchCard(my, index) {
            setStep('preview.step.launch');
            const picked = minis[index] || minis[0];
            const host = screen.getBoundingClientRect();
            const rect = picked.getBoundingClientRect();
            const tone = picked.className.match(/\bg\d\b/);
            ghost.className = `demo-ghost${tone ? ' ' + tone[0] : ''}`;
            ghost.style.left = `${rect.left - host.left}px`;
            ghost.style.top = `${rect.top - host.top}px`;
            ghost.style.width = `${rect.width}px`;
            ghost.style.height = `${rect.height}px`;

            requestAnimationFrame(() => ghost.classList.add('is-flying'));
            toast.classList.add('is-visible');
            await wait(460, my);
            toast.classList.remove('is-visible');
            picked.classList.add('is-dim');
            ghost.classList.add('is-out');
            await wait(520, my);
            strip.classList.remove('is-live');
            ghost.className = 'demo-ghost';
            ghost.removeAttribute('style');
        }

        async function playAll(my) {
            reset();
            setStep('preview.step.reveal');
            await wait(90, my);
            deck.classList.add('is-live');
            await wait(820, my);
            await flipPage(my);
            await wait(240, my);
            const index = await drawCard(my);
            await wait(220, my);
            await launchCard(my, index);
            setStep('preview.step.done');
        }

        async function playOne(kind, my) {
            reset();
            setStep('preview.step.reveal');
            deck.classList.add('is-live');
            await wait(620, my);
            if (kind === 'flip') {
                await flipPage(my);
            } else if (kind === 'draw') {
                await drawCard(my);
            } else {
                const index = await drawCard(my);
                await wait(120, my);
                await launchCard(my, index);
            }
            setStep('preview.step.done');
        }

        async function play(kind) {
            const my = ++token;
            setActive(kind);
            try {
                if (kind === 'all') await playAll(my);
                else await playOne(kind, my);
            } catch (err) {
                if (!err || err.message !== 'cancel') console.warn(err);
            }
        }

        buttons.forEach((btn) => {
            btn.addEventListener('click', () => play(btn.dataset.demo));
        });

        // 滚动进入视口时自动完整播放一次
        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    observer.disconnect();
                    if (!motionReduce) setTimeout(() => play('all'), 420);
                });
            }, { threshold: 0.5 });
            observer.observe(screen);
        }
    }

/* ---------- 初始化 ---------- */
    function init() {
        // 语言与菜单需在启动动画打字前应用，保证标题用当前语言
        initI18n();
        initNavMenu();

        // 启动动画立即播放，不等待任何资源
        setTimeout(initSplash, 0);

        initNavbarScroll();
        initBackToTop();
        initCardTilt();
        initCtaForm();
        initSmoothScroll();
        initCursorGlow();
        initParallax();
        initNavCta();
        initFeedback();
        initDownloadLinks();
        initPreview();
    }

    // 如果 DOM 已就绪
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
