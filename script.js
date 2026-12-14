(function () {
  // --- Theme: apply immediately to prevent flash of wrong theme ---
  var THEME_KEY = '_theme';
  var savedTheme = localStorage.getItem(THEME_KEY) || 'light';
  if (savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }

  // --- Avatar: 多层 fallback 链，彻底解决上线后路径/大小写问题 ---
  // 策略：默认 src 已经是永不 404 的 SVG Data URI（不会出现空圆圈）
  //       JS 主动按优先级依次尝试加载真实头像，成功则替换 SVG
  var __AVATAR_FALLBACK_SVG__ = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g"><stop offset="0%" stop-color="#667eea"/><stop offset="100%" stop-color="#764ba2"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><circle cx="100" cy="78" r="36" fill="rgba(255,255,255,0.9)"/><ellipse cx="100" cy="176" rx="60" ry="50" fill="rgba(255,255,255,0.9)"/><text x="100" y="108" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="50" font-weight="700" text-anchor="middle" fill="#667eea">云</text></svg>'
  );

  // P1: 先尝试从 base64 txt 文件加载（完整还原原图，不依赖 png 文件命名）
  //     给 8 种大小写/路径组合
  var __AVATAR_TXT_CHAIN__ = [
    'User/avatar.txt', 'user/avatar.txt', 'USER/avatar.txt',
    'User/Avatar.txt', 'user/Avatar.txt',
    'user/avatars.txt',  // 手滑容错
    'assets/avatar.txt', 'img/avatar.txt'
  ];

  // P2: 如果 txt 全失败，再试直接 png 路径
  var __AVATAR_PATH_CHAIN__ = [
    'User/avatar.png', 'user/avatar.png', 'USER/avatar.png',
    'User/Avatar.png', 'user/Avatar.png',
    'User/avatar-placeholder.svg', 'user/avatar-placeholder.svg',
    'User/Avatar-placeholder.svg', 'user/Avatar-placeholder.svg',
    'assets/avatar.png', 'img/avatar.png'
  ];

  // 兼容：保留 window.__avatarFallback，旧的 onerror 逻辑仍可触发
  window.__avatarFallback = function (imgEl) {
    if (!imgEl) return;
    var idx = parseInt(imgEl.getAttribute('data-fallback-idx') || '0', 10);
    imgEl.onerror = null;
    if (idx < __AVATAR_PATH_CHAIN__.length) {
      imgEl.setAttribute('data-fallback-idx', idx + 1);
      var nextPath = __AVATAR_PATH_CHAIN__[idx];
      imgEl.onerror = function () { window.__avatarFallback(imgEl); };
      imgEl.src = nextPath;
    } else {
      imgEl.src = __AVATAR_FALLBACK_SVG__;
    }
  };

  // 用 <img> 预加载一个 URL，resolve(true) 成功，resolve(false) 失败
  function probeImage(url) {
    return new Promise(function (resolve) {
      try {
        var probe = new Image();
        var timer = setTimeout(function () { try { probe.src = ''; } catch (e) {} resolve(false); }, 5000);
        probe.onload = function () { clearTimeout(timer); resolve(true); };
        probe.onerror = function () { clearTimeout(timer); resolve(false); };
        probe.src = url;
      } catch (e) {
        resolve(false);
      }
    });
  }

  // fetch 一个 txt 文件并返回文本内容（失败返回 null）
  function fetchTextSafe(url) {
    return new Promise(function (resolve) {
      try {
        if (typeof fetch !== 'function') { resolve(null); return; }
        var timer = setTimeout(function () { resolve(null); }, 5000);
        fetch(url, { cache: 'no-store' })
          .then(function (r) { if (!r.ok) throw new Error('fail'); return r.text(); })
          .then(function (t) { clearTimeout(timer); resolve(t); })
          .catch(function () { clearTimeout(timer); resolve(null); });
      } catch (e) {
        resolve(null);
      }
    });
  }

  function applyAvatarDataUrl(avatarEl, dataUrl) {
    try {
      avatarEl.onerror = null;
      // 先取消任何正在进行的请求
      avatarEl.removeAttribute('src');
      avatarEl.src = dataUrl;
      // 就算 dataUrl 异常失败，也回落到 SVG（理论上不会）
      avatarEl.onerror = function () {
        avatarEl.onerror = null;
        avatarEl.src = __AVATAR_FALLBACK_SVG__;
      };
      return true;
    } catch (e) {
      return false;
    }
  }

  function initializeAvatar() {
    var avatarEl = document.getElementById('heroAvatar');
    if (!avatarEl) return;

    // 如果当前 src 已经是可用的图片（以 data:image/ 或 .png/.jpg/.svg 结尾），
    // 且图片已加载成功，直接加浮动动画后返回
    var currentSrc = avatarEl.getAttribute('src') || '';
    var isImageSrc = currentSrc.indexOf('data:image/') === 0 ||
                     /\.(png|jpg|jpeg|gif|svg|webp)(\?.*)?$/i.test(currentSrc);
    if (isImageSrc && avatarEl.complete && avatarEl.naturalWidth > 0) {
      avatarEl.classList.add('is-floating');
      return;
    }

    // 兜底：加载失败则回落到 SVG
    avatarEl.onerror = function () {
      avatarEl.onerror = null;
      avatarEl.src = __AVATAR_FALLBACK_SVG__;
    };

    // 优先级 1：直接尝试加载 png 文件路径（最常用方案）
    var pngPaths = ['User/avatar.png', 'user/avatar.png'];
    var tryPng = function (idx) {
      if (idx >= pngPaths.length) {
        // png 全失败，回落到 txt base64 或 SVG
        avatarEl.src = __AVATAR_FALLBACK_SVG__;
        return;
      }
      var url = pngPaths[idx];
      probeImage(url).then(function (ok) {
        if (ok) {
          avatarEl.src = url;
          avatarEl.classList.add('is-floating');
        } else {
          tryPng(idx + 1);
        }
      });
    };
    tryPng(0);
  }

  // DOM ready 时立即执行头像初始化（与主题一样，越早越好）
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeAvatar);
  } else {
    initializeAvatar();
  }

  // --- Display Mode (mobile / desktop) ---
  // 三种取值：auto（跟随窗口宽度自动） / mobile（强制移动端） / desktop（强制桌面端）
  var MODE_KEY = '_display_mode';
  var MOBILE_BREAKPOINT = 900;
  var forceMode = localStorage.getItem(MODE_KEY) || 'auto';

  function isMobileUA() {
    if (forceMode === 'mobile') return true;
    if (forceMode === 'desktop') return false;
    return window.innerWidth <= MOBILE_BREAKPOINT;
  }

  function isMobileMode() {
    if (forceMode === 'mobile') return true;
    if (forceMode === 'desktop') return false;
    return document.documentElement.classList.contains('is-mobile') || isMobileUA();
  }

  function applyDisplayMode(mode, reloadBg) {
    mode = mode || 'auto';
    forceMode = mode;
    localStorage.setItem(MODE_KEY, mode);

    var root = document.documentElement;
    if (mode === 'mobile') {
      root.classList.add('is-mobile');
    } else if (mode === 'desktop') {
      root.classList.remove('is-mobile');
    } else {
      // auto: 跟随窗口宽度
      if (window.innerWidth <= MOBILE_BREAKPOINT) root.classList.add('is-mobile');
      else root.classList.remove('is-mobile');
    }

    if (reloadBg) {
      loadBackground(function () {
        if (pageHome && pageHome.classList.contains('is-active')) {
          resetPageAnimations('home', pageHome);
          startAvatarFloat();
        }
      });
    }
  }

  var heroBg = document.getElementById('heroBg');
  var hero = document.getElementById('hero');
  var header = document.querySelector('.site-header');
  var pageHome = document.getElementById('pageHome');
  var pageAbout = document.getElementById('pageAbout');
  var pageWork = document.getElementById('pageWork');
  var pageTools = document.getElementById('pageTools');
  var pageContact = document.getElementById('pageContact');

  var pageMap = {
    home: pageHome,
    about: pageAbout,
    work: pageWork,
    tools: pageTools,
    contact: pageContact
  };

  var BING_WALLPAPER = 'https://bing.biturl.top/?resolution=1920&format=image&index=0&mkt=zh-CN';

  function setBackground(url, onReady) {
    if (!heroBg || !url) {
      if (onReady) onReady();
      return;
    }
    // 加时间戳避免缓存不同尺寸 API 间互相冲突
    var cacheBuster = (url.indexOf('?') === -1 ? '?' : '&') + '_t=' + Date.now();
    var fullUrl = url + cacheBuster;
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      heroBg.style.backgroundImage = 'url("' + fullUrl + '")';
      heroBg.classList.remove('bg-loaded');
      heroBg.offsetHeight;
      heroBg.classList.add('bg-loaded');
      if (onReady) onReady();
    };
    img.onerror = function () {
      heroBg.style.backgroundImage = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
      heroBg.classList.remove('bg-loaded');
      heroBg.offsetHeight;
      heroBg.classList.add('bg-loaded');
      if (onReady) onReady();
    };
    img.src = fullUrl;
  }

  function readInlineConfig() {
    var el = document.getElementById('api-config');
    if (!el) return null;
    var text = el.textContent || '';
    var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(function (l) {
      return l && !l.startsWith('#') && (l.startsWith('http') || l.startsWith('//'));
    });
    if (lines.length === 0) return null;
    // 第 1 行 = 桌面端；第 2 行 = 移动端（缺失时回退第 1 行）
    return {
      desktop: lines[0] || null,
      mobile: lines[1] || lines[0] || null
    };
  }

  function readTextConfig(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) return null;
      return r.text();
    }).then(function (text) {
      if (!text) return null;
      var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(function (l) {
        return l && !l.startsWith('#') && (l.startsWith('http') || l.startsWith('//'));
      });
      if (lines.length === 0) return null;
      return {
        desktop: lines[0] || null,
        mobile: lines[1] || lines[0] || null
      };
    }).catch(function () { return null; });
  }

  async function loadBackground(onReady) {
    var cfg = readInlineConfig();
    if (cfg) {
      setBackground(isMobileMode() ? cfg.mobile : cfg.desktop, onReady);
      return;
    }
    cfg = await readTextConfig('API/API.txt');
    if (cfg) {
      setBackground(isMobileMode() ? cfg.mobile : cfg.desktop, onReady);
      return;
    }
    setBackground(BING_WALLPAPER, onReady);
  }

  // --- Sidebar (mobile nav) ---
  var sidebar = document.getElementById('sidebar');
  var sidebarBackdrop = document.getElementById('sidebarBackdrop');
  var sidebarCloseBtn = document.getElementById('sidebarClose');
  var navHamburger = document.getElementById('navHamburger');
  var sidebarThemeToggle = document.getElementById('sidebarThemeToggle');
  var sidebarConsole = document.getElementById('sidebarConsole');
  var sidebarConsoleBtn = document.getElementById('sidebarConsoleBtn');
  var sidebarLinks = document.querySelectorAll('.sidebar-link');

  function openSidebar() {
    if (!sidebar) return;
    sidebar.classList.add('is-open');
    sidebar.setAttribute('aria-hidden', 'false');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('is-open');
    if (navHamburger) navHamburger.setAttribute('aria-expanded', 'true');
  }
  function closeSidebar() {
    if (!sidebar) return;
    sidebar.classList.remove('is-open');
    sidebar.setAttribute('aria-hidden', 'true');
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('is-open');
    if (navHamburger) navHamburger.setAttribute('aria-expanded', 'false');
  }
  if (navHamburger) navHamburger.addEventListener('click', function () {
    if (sidebar && sidebar.classList.contains('is-open')) closeSidebar(); else openSidebar();
  });
  if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeSidebar);
  if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', closeSidebar);
  // 侧边栏主题按钮复用顶部主题切换的逻辑（只是复用同一个 handler）
  if (sidebarThemeToggle) sidebarThemeToggle.addEventListener('click', function (e) {
    e.preventDefault();
    // 通过派发点击事件让顶部 themeToggle 统一处理
    if (themeToggle) themeToggle.click();
  });
  if (sidebarConsoleBtn) sidebarConsoleBtn.addEventListener('click', function (e) {
    e.preventDefault();
    closeSidebar();
    if (consoleBtn) consoleBtn.click();
  });

  // 页面切换时同步 sidebar 的 is-active 项
  function syncSidebarActive(pageName) {
    if (!sidebarLinks) return;
    sidebarLinks.forEach(function (a) {
      if (!a || !a.dataset) return;
      if (a.dataset.page === pageName) a.classList.add('is-active');
      else a.classList.remove('is-active');
    });
  }
  sidebarLinks.forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var page = a.getAttribute('data-page');
      closeSidebar();
      setTimeout(function () { switchPage(page); }, 220);
    });
  });

  // --- SPA Page Switching ---
  var currentPage = 'home';
  var isSwitching = false;

  function updateHeaderState() {
    if (currentPage !== 'home') {
      header.classList.remove('header-over-hero');
      return;
    }
    if (!hero) return;
    var heroBottom = hero.getBoundingClientRect().bottom;
    if (heroBottom <= 0) {
      header.classList.remove('header-over-hero');
    } else {
      header.classList.add('header-over-hero');
    }
  }

  function startAvatarFloat() {
    var avatar = pageHome ? pageHome.querySelector('.hero-avatar') : null;
    if (!avatar) return;
    setTimeout(function () {
      avatar.classList.add('is-floating');
    }, 900);
  }

  function resetPageAnimations(pageName, pageEl) {
    if (!pageEl) return;
    var avatar = pageEl.querySelector('.hero-avatar');
    if (avatar) avatar.classList.remove('is-floating');

    var animatedEls = pageEl.querySelectorAll('.hero-avatar, .hero-greeting, .hero-title, .hero-subtitle, .hero-actions, .hero-actions .btn, .hero-footer, .about-title, .about-subtitle, .about-content .section-text, .work-title, .work-subtitle, .work-card, .tools-title, .tools-subtitle, .contact-title, .contact-subtitle, .contact-links a');
    animatedEls.forEach(function (el) {
      el.style.animation = 'none';
      el.style.opacity = '';
      el.style.transform = '';
      el.style.filter = '';
      el.style.letterSpacing = '';
      el.offsetHeight;
      // Keep animation:none so CSS can re-trigger via .is-entering-animate rule
      // The CSS rule has higher specificity than inline style for the override
    });

    if (pageName === 'home') {
      var bg = pageEl.querySelector('.hero-bg');
      if (bg) {
        bg.style.opacity = '';
        bg.style.transition = '';
      }
      if (heroBg) heroBg.classList.add('bg-loaded');
    }
  }

  function switchPage(pageName) {
    if (isSwitching || pageName === currentPage) return;
    isSwitching = true;

    var oldPage = pageMap[currentPage];
    var newPage = pageMap[pageName];

    if (!oldPage || !newPage) {
      isSwitching = false;
      return;
    }

    var isLeavingHome = (currentPage === 'home');
    var isEnteringHome = (pageName === 'home');

    // ========== STEP 1: EXIT old page ==========
    oldPage.classList.remove('is-active');
    oldPage.classList.add('is-leaving');

    // Header slides up when leaving home (controls sync)
    if (isLeavingHome && header) {
      header.classList.add('is-header-exit');
    }

    // ========== STEP 2: WAIT for exit to complete ==========
    var exitDuration = isLeavingHome ? 700 : 350;

    setTimeout(function () {
      // Clean up old page
      oldPage.classList.remove('is-leaving');
      oldPage.style.position = 'absolute';
      oldPage.style.inset = '0';
      oldPage.style.visibility = 'hidden';

      // ========== STEP 3: PREPARE new page ==========
      newPage.classList.remove('is-active', 'is-leaving', 'is-entering', 'is-entering-animate');
      newPage.style.position = '';
      newPage.style.inset = '';
      newPage.style.visibility = '';

      // Reset animations so they can replay
      resetPageAnimations(pageName, newPage);

      // Set up initial state
      newPage.classList.add('is-entering');

      if (isEnteringHome) {
        window.scrollTo(0, 0);
        // Header is already in exit state (from leaving home),
        // will slide down in STEP 4 when entrance triggers
      } else {
        // Entering non-home page: ensure header is visible
        if (header) header.classList.remove('is-header-exit');
      }

      // ========== STEP 4: TRIGGER entrance ==========
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          newPage.classList.remove('is-entering');
          newPage.classList.add('is-entering-animate');

          if (isEnteringHome) {
            // Header slides in with home entrance animation
            if (header) header.classList.remove('is-header-exit');
          }

          // Start avatar float
          if (isEnteringHome) {
            startAvatarFloat();
          }

          // ========== STEP 5: FINISH ==========
            var enterDuration = isEnteringHome ? 1700 : 550;

            setTimeout(function () {
              newPage.classList.remove('is-entering-animate');
              newPage.classList.add('is-active');

              newPage.style.position = '';
              newPage.style.inset = '';
              newPage.style.visibility = '';

              // For home page: ensure CSS animations are in their completed state
            if (isEnteringHome) {
              var els = newPage.querySelectorAll('.hero-avatar, .hero-greeting, .hero-title, .hero-subtitle, .hero-actions, .hero-actions .btn, .hero-footer');
              els.forEach(function (el) {
                el.style.opacity = '';
                el.style.transform = '';
                el.style.filter = '';
                el.style.letterSpacing = '';
                el.style.animation = '';
              });
            }

              currentPage = pageName;
              updateActiveNav();
              syncSidebarActive(pageName);
              updateHeaderState();
              isSwitching = false;
            }, enterDuration);
        });
      });
    }, exitDuration);
  }

  function updateActiveNav() {
    document.querySelectorAll('.nav-links a[data-page]').forEach(function (link) {
      var page = link.getAttribute('data-page');
      if (page === currentPage) {
        link.classList.add('is-active');
      } else {
        link.classList.remove('is-active');
      }
    });
    syncSidebarActive(currentPage);
  }

  // Click handler: any element with data-page attribute (nav links + hero buttons)
  document.querySelectorAll('[data-page]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      var pageName = el.getAttribute('data-page');
      if (!pageName) return;
      if (el.tagName === 'A') e.preventDefault();
      switchPage(pageName);
    });
  });

  // --- Initial load ---
  updateActiveNav();

  // Animate header slide-down on first load
  if (header) {
    header.style.transform = 'translateY(-100%)';
    header.style.opacity = '0';
    header.offsetHeight;
    header.style.transform = '';
    header.style.opacity = '';
  }

  // Trigger homepage entrance animations on load
  if (pageHome) {
    pageHome.classList.add('is-entering');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        pageHome.classList.remove('is-entering');
        pageHome.classList.add('is-entering-animate');

        setTimeout(function () {
          pageHome.classList.remove('is-entering-animate');
          pageHome.classList.add('is-active');

          // Lock final visual state
          var els = pageHome.querySelectorAll('.hero-avatar, .hero-greeting, .hero-title, .hero-subtitle, .hero-actions, .hero-actions .btn, .hero-footer');
          els.forEach(function (el) {
            el.style.opacity = '';
            el.style.transform = '';
            el.style.filter = '';
            el.style.letterSpacing = '';
            el.style.animation = '';
          });

          startAvatarFloat();
        }, 1500);
      });
    });
  } else {
    startAvatarFloat();
  }

  if (heroBg) {
    loadBackground(updateHeaderState);
  }
  updateHeaderState();

  // Scroll listener for header state on home page
  var spaContainer = document.getElementById('spaContainer');
  function onSpaScroll() {
    if (currentPage === 'home') {
      updateHeaderState();
    }
  }
  if (spaContainer) {
    spaContainer.addEventListener('scroll', onSpaScroll, { passive: true });
  } else {
    window.addEventListener('scroll', onSpaScroll, { passive: true });
  }

  // Auto-detect mobile/desktop based on window width (only in auto mode)
  window.addEventListener('resize', function () {
    if (forceMode !== 'auto') return;
    var shouldMobile = window.innerWidth <= MOBILE_BREAKPOINT;
    var root = document.documentElement;
    if (shouldMobile) {
      root.classList.add('is-mobile');
    } else {
      root.classList.remove('is-mobile');
    }
  });

  // Mouse parallax on home page
  if (hero && heroBg) {
    var targetX = 0;
    var targetY = 0;
    var currentX = 0;
    var currentY = 0;
    var parallaxRaf = null;

    hero.addEventListener('mousemove', function (e) {
      var rect = hero.getBoundingClientRect();
      var x = (e.clientX - rect.left) / rect.width - 0.5;
      var y = (e.clientY - rect.top) / rect.height - 0.5;
      targetX = x * 3;
      targetY = y * 3;
      ensureParallax();
    });

    hero.addEventListener('mouseleave', function () {
      targetX = 0;
      targetY = 0;
      ensureParallax();
    });

    function ensureParallax() {
      if (parallaxRaf !== null) return;
      parallaxRaf = requestAnimationFrame(function tick() {
        parallaxRaf = null;
        currentX += (targetX - currentX) * 0.015;
        currentY += (targetY - currentY) * 0.015;
        if (currentPage === 'home') {
          heroBg.style.transform = 'translate3d(' + currentX.toFixed(2) + '%, ' + currentY.toFixed(2) + '%, 0)';
        }
        if (currentPage === 'home' || Math.abs(targetX - currentX) > 0.01 || Math.abs(targetY - currentY) > 0.01) {
          parallaxRaf = requestAnimationFrame(tick);
        }
      });
    }
  }

  // --- Machine Detection & Console ---
  var ADMIN_KEY = 'yun_admin_authed';
  var navConsole = document.getElementById('navConsole');
  var consoleBtn = document.getElementById('consoleBtn');
  var consolePanel = document.getElementById('consolePanel');
  var consoleClose = document.getElementById('consoleClose');
  var consoleBody = document.getElementById('consoleBody');
  var consoleInput = document.getElementById('consoleInput');
  var consoleSend = document.getElementById('consoleSend');

  function hashCode(str) {
    var hash = 0;
    for (var i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16).toUpperCase();
  }

  function getCanvasFingerprint() {
    try {
      var canvas = document.createElement('canvas');
      var ctx = canvas.getContext('2d');
      canvas.width = 200;
      canvas.height = 50;
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillStyle = '#f60';
      ctx.fillRect(0, 0, 200, 50);
      ctx.fillStyle = '#069';
      ctx.fillText('fingerprint', 2, 2);
      ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
      ctx.fillText('fingerprint', 4, 4);
      var data = canvas.toDataURL();
      return hashCode(data.slice(0, 2000));
    } catch (e) {
      return 'nocanvas';
    }
  }

  function getWebGLFingerprint() {
    try {
      var canvas = document.createElement('canvas');
      var gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return 'nogl';
      var info = gl.getParameter(gl.VENDOR) + '|' +
                 gl.getParameter(gl.RENDERER) + '|' +
                 gl.getParameter(gl.VERSION);
      return hashCode(info);
    } catch (e) {
      return 'nogl';
    }
  }

  function generateFingerprint() {
    var parts = [
      navigator.platform || 'unknown',
      screen.width + 'x' + screen.height + 'x' + (window.screen.colorDepth || 0),
      new Date().getTimezoneOffset(),
      navigator.language || 'unknown',
      navigator.hardwareConcurrency || 0,
      navigator.deviceMemory || 0,
      getCanvasFingerprint(),
      getWebGLFingerprint()
    ];
    var raw = parts.join('||');
    return hashCode(raw).padStart(8, '0');
  }

  function getAllowedFingerprints() {
    var el = document.getElementById('api-config');
    if (!el) return [];
    var text = el.textContent;
    var fps = [];
    text.split('\n').forEach(function (line) {
      line = line.trim();
      if (line && !line.startsWith('#') && /^[A-F0-9]{6,}$/.test(line)) {
        fps.push(line);
      }
    });
    return fps;
  }

  var currentFingerprint = generateFingerprint();

  function detectMachine() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1') {
      localStorage.setItem(ADMIN_KEY, '1');
      cleanUrl();
      return true;
    }
    if (params.get('admin') === '0') {
      localStorage.removeItem(ADMIN_KEY);
      cleanUrl();
      return false;
    }
    if (params.get('fp') === '1') {
      cleanUrl();
      return 'FINGERPRINT_MODE';
    }
    var allowed = getAllowedFingerprints();
    var fingerprintMatch = allowed.indexOf(currentFingerprint) !== -1;
    if (fingerprintMatch) {
      localStorage.setItem(ADMIN_KEY, '1');
      return true;
    }
    if (localStorage.getItem(ADMIN_KEY) === '1') {
      localStorage.removeItem(ADMIN_KEY);
      return false;
    }
    return false;
  }

  function cleanUrl() {
    var url = new URL(window.location.href);
    url.searchParams.delete('admin');
    url.searchParams.delete('fp');
    window.history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);
  }

  function log(msg, type) {
    var entry = document.createElement('div');
    entry.className = 'console-log-entry console-log-' + (type || 'info');
    var time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    entry.textContent = '[' + time + '] ' + msg;
    consoleBody.appendChild(entry);
    consoleBody.scrollTop = consoleBody.scrollHeight;
    console.log('[' + (type || 'info').toUpperCase() + '] ' + msg);
  }

  function toggleConsole(show) {
    if (typeof show === 'boolean') {
      consolePanel.classList.toggle('active', show);
    } else {
      consolePanel.classList.toggle('active');
    }
    if (consolePanel.classList.contains('active')) {
      log('控制台已打开', 'success');
      log('本机指纹: ' + currentFingerprint, 'info');
      log('可用命令: help, info, clear, unlock, lock, fingerprint');
      setTimeout(function () { consoleInput.focus(); }, 100);
    }
  }

  function setConsoleVisible(visible) {
    if (navConsole) navConsole.style.display = visible ? '' : 'none';
    if (sidebarConsole) sidebarConsole.style.display = visible ? '' : 'none';
  }

  function execCommand(cmd) {
    cmd = (cmd || '').trim();
    var lower = cmd.toLowerCase();
    if (!lower) return;

    // 带参数命令先行处理：/ModeStyle xxx
    if (lower.indexOf('/modestyle') === 0) {
      var parts = cmd.split(/\s+/).filter(Boolean);
      var arg = (parts[1] || '').toLowerCase();
      if (arg !== 'mobile' && arg !== 'desktop' && arg !== 'auto' && arg !== '') {
        log('用法: /ModeStyle [mobile|desktop|auto]', 'error');
        log('  mobile  - 强制使用移动端布局（侧边栏 + 手机版壁纸API）', 'info');
        log('  desktop - 强制使用桌面端布局（顶部导航 + 桌面版壁纸API）', 'info');
        log('  auto    - 恢复自动检测（跟随设备和窗口宽度）', 'info');
        log('  无参数  - 显示当前模式', 'info');
        return;
      }
      if (arg === '') {
        log('当前显示模式: ' + forceMode, 'success');
        log('当前生效状态: ' + (isMobileMode() ? '移动端布局' : '桌面端布局'), 'info');
        return;
      }
      applyDisplayMode(arg, true);
      log('已切换显示模式 -> ' + arg, 'success');
      if (arg === 'mobile') log('已启用：侧边栏导航 + 移动端壁纸API', 'info');
      if (arg === 'desktop') log('已启用：顶部桌面导航 + 桌面端壁纸API', 'info');
      if (arg === 'auto') log('已恢复：根据设备UA/屏幕宽度自动切换', 'info');
      return;
    }

    switch (lower) {
      case 'help':
        log('命令列表:', 'info');
        log('  help                  - 显示帮助', 'info');
        log('  info                  - 显示本机信息', 'info');
        log('  clear                 - 清空日志', 'info');
        log('  unlock                - 解锁本机为管理机', 'info');
        log('  lock                  - 锁定本机为普通模式', 'info');
        log('  fingerprint           - 显示/复制本机指纹码', 'info');
        log('  /ModeStyle [mode]     - 切换显示模式 (mobile/desktop/auto)', 'info');
        break;
      case 'info':
        log('本机信息:', 'success');
        log('  平台: ' + navigator.platform, 'info');
        log('  屏幕: ' + screen.width + 'x' + screen.height, 'info');
        log('  语言: ' + navigator.language, 'info');
        log('  时区: ' + Intl.DateTimeFormat().resolvedOptions().timeZone, 'info');
        log('  在线: ' + (navigator.onLine ? '是' : '否'), 'info');
        log('  指纹: ' + currentFingerprint, 'info');
        log('  管理模式: ' + (isAdmin ? '已启用' : '未启用'), 'info');
        log('  显示模式: ' + forceMode + ' -> ' + (isMobileMode() ? '移动端布局' : '桌面端布局'), 'info');
        break;
      case 'clear':
        consoleBody.innerHTML = '';
        break;
      case 'unlock':
        localStorage.setItem(ADMIN_KEY, '1');
        setConsoleVisible(true);
        isAdmin = true;
        log('本机已标记为管理机，刷新后生效', 'success');
        break;
      case 'lock':
        localStorage.removeItem(ADMIN_KEY);
        setConsoleVisible(false);
        isAdmin = false;
        log('本机已退出管理模式，刷新后生效', 'warn');
        break;
      case 'fingerprint':
        log('本机指纹码: ' + currentFingerprint, 'success');
        log('复制这行代码到 index.html 中 api-config 区块的新行（以 # 开头的注释行之后）即可自动识别', 'info');
        break;
      default:
        log('未知命令: ' + cmd + ' (输入 help 查看列表)', 'error');
    }
  }

  var isAdmin = detectMachine();
  if (isAdmin === 'FINGERPRINT_MODE') {
    localStorage.setItem(ADMIN_KEY, '1');
    isAdmin = true;
    setConsoleVisible(true);
    setTimeout(function () {
      toggleConsole(true);
      log('本机指纹码: ' + currentFingerprint, 'success');
      log('请复制这行指纹码到 index.html 的 api-config 区块，下次访问将自动识别', 'info');
      log('配置格式: 在 # 注释行之后单独一行粘贴指纹码', 'info');
    }, 200);
  } else if (isAdmin) {
    setConsoleVisible(true);
    log('检测到管理机，控制台已启用', 'success');
    log('本机指纹: ' + currentFingerprint, 'info');
  } else {
    setConsoleVisible(false);
  }

  consoleBtn.addEventListener('click', function (e) {
    e.preventDefault();
    toggleConsole();
  });

  consoleClose.addEventListener('click', function () {
    toggleConsole(false);
  });

  function sendCommand() {
    var cmd = consoleInput.value;
    consoleInput.value = '';
    execCommand(cmd);
  }

  consoleSend.addEventListener('click', sendCommand);
  consoleInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') sendCommand();
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey && e.shiftKey && e.key === 'A') {
      e.preventDefault();
      if (isAdmin) {
        var current = localStorage.getItem(ADMIN_KEY);
        if (current === '1') {
          localStorage.removeItem(ADMIN_KEY);
          navConsole.style.display = 'none';
          isAdmin = false;
          log('已退出管理模式', 'warn');
        } else {
          localStorage.setItem(ADMIN_KEY, '1');
          navConsole.style.display = '';
          isAdmin = true;
          log('已进入管理模式', 'success');
        }
      } else {
        localStorage.setItem(ADMIN_KEY, '1');
        navConsole.style.display = '';
        isAdmin = true;
        toggleConsole(true);
        log('本机指纹: ' + currentFingerprint, 'success');
        log('提示: 可访问 ?fp=1 直接查看指纹码', 'info');
      }
    }
  });

  // --- Theme Toggle ---
  var themeToggle = document.getElementById('themeToggle');
  var themeTransition = document.getElementById('themeTransition');
  var isAnimating = false;

  function getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    if (!themeToggle) return;
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      themeToggle.classList.add('is-dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      themeToggle.classList.remove('is-dark');
    }
  }

  function playThemeTransition(nextTheme) {
    if (!themeTransition || isAnimating) {
      applyTheme(nextTheme);
      return;
    }
    isAnimating = true;

    var rect = themeToggle.getBoundingClientRect();
    var centerX = rect.left + rect.width / 2;
    var centerY = rect.top + rect.height / 2;

    // 当前主题 = 源色（扩张阶段的颜色）；nextTheme = 目标色（收回渐变的终点）
    var currentTheme = getCurrentTheme();
    var goingDark = nextTheme === 'dark'; // light → dark
    var goingLight = nextTheme === 'light'; // dark → light

    // 清理所有动画类
    themeTransition.classList.remove(
      'theme-source-dark',
      'theme-source-light',
      'theme-retract-dark-to-light',
      'theme-retract-light-to-dark',
      'theme-animate'
    );

    // 扩张阶段使用"源色"：用户看到的背景色与当前页面一致，不会突兀
    themeTransition.classList.add(currentTheme === 'dark' ? 'theme-source-dark' : 'theme-source-light');

    themeTransition.style.left = centerX + 'px';
    themeTransition.style.top = centerY + 'px';
    themeTransition.style.opacity = '1';
    themeTransition.style.pointerEvents = 'auto';

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        themeTransition.classList.add('theme-animate');
      });
    });

    // 扩张接近完全覆盖全屏时切换主题（此时遮罩盖住了真实内容，切换无感）
    setTimeout(function () {
      applyTheme(nextTheme);
      themeTransition.classList.remove('theme-animate');
      // 收回阶段使用正确方向：黑→白 还是 白→黑
      if (goingLight) {
        themeTransition.classList.add('theme-retract-dark-to-light');
      } else if (goingDark) {
        themeTransition.classList.add('theme-retract-light-to-dark');
      }
    }, 380);

    // 收回结束清理
    setTimeout(function () {
      themeTransition.classList.remove(
        'theme-retract-dark-to-light',
        'theme-retract-light-to-dark'
      );
      themeTransition.style.opacity = '0';
      themeTransition.style.pointerEvents = 'none';
      isAnimating = false;
    }, 950);
  }

  if (themeToggle) {
    applyTheme(savedTheme);

    themeToggle.addEventListener('click', function (e) {
      if (isAnimating) return;
      e.preventDefault();
      var current = themeToggle.classList.contains('is-dark') ? 'dark' : 'light';
      var next = current === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_KEY, next);
      playThemeTransition(next);
    });
  }
})();
