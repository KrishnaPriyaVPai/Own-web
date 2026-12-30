/**
 * Portfolio interactions
 * Inspired by dennis snellenberg's site: smooth scroll, magnetic buttons,
 * preloader, marquee, work preview cursor, menu overlay, reveal animations.
 */
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  // ---------------------------
  // Helpers
  // ---------------------------
  const $ = (s, ctx = document) => ctx.querySelector(s);
  const $$ = (s, ctx = document) => Array.from(ctx.querySelectorAll(s));
  const lerp = (a, b, n) => (1 - n) * a + n * b;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  const isTouch = () => window.matchMedia('(pointer: coarse), (hover: none)').matches;
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------
  // Preloader
  // ---------------------------
  const preloader = $('#preloader');
  const preloaderWord = $('#preloaderWord');
  const words = ['Hello', 'സ്വാഗതം', 'नमस्ते'];
  let wordIndex = 0;

  function runPreloader() {
    if (!preloader || !preloaderWord || reduceMotion()) {
      document.body.classList.remove('is-loading');
      if (preloader) { preloader.style.display = 'none'; preloader.classList.add('done'); }
      window.dispatchEvent(new CustomEvent('app:ready'));
      return Promise.resolve();
    }

    preloader.classList.add('ready');
    preloaderWord.textContent = words[0];

    return new Promise((resolve) => {
      let done = false;
      const safeFinish = () => { if (done) return; done = true; finish(); };
      const cycle = () => {
        wordIndex++;
        if (wordIndex < words.length) {
          preloaderWord.style.opacity = '0';
          setTimeout(() => {
            preloaderWord.textContent = words[wordIndex];
            preloaderWord.style.opacity = '1';
          }, 100);
          setTimeout(cycle, wordIndex === words.length - 1 ? 420 : 170);
        } else {
          setTimeout(safeFinish, 220);
        }
      };
      const finish = () => {
        preloader.style.transition = 'transform 0.9s cubic-bezier(0.76, 0, 0.24, 1), border-radius 0.9s cubic-bezier(0.76, 0, 0.24, 1)';
        preloader.style.transform = 'translateY(-110%)';
        preloader.style.borderRadius = '0 0 45% 45%';
        document.body.classList.remove('is-loading');
        window.dispatchEvent(new CustomEvent('app:ready'));
        setTimeout(() => {
          preloader.classList.add('done');
          preloader.style.display = 'none';
          resolve();
        }, 950);
      };
      setTimeout(safeFinish, 2600); // failsafe
      setTimeout(cycle, 320);
    });
  }

  // ---------------------------
  // Smooth scroll (Lenis)
  // ---------------------------
  let lenis = null;
  function initSmoothScroll() {
    if (reduceMotion() || typeof Lenis === 'undefined') return;
    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
    });

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    // anchor links
    $$('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const id = a.getAttribute('href');
        if (!id || id === '#') return;
        const target = $(id);
        if (!target) return;
        e.preventDefault();
        closeMenu();
        // keep section tops clear of the fixed mobile bar
        lenis.scrollTo(target, { offset: window.innerWidth <= 860 ? -64 : 0, duration: 1.2 });
      });
    });
  }

  // ---------------------------
  // Custom cursor disabled
  // ---------------------------
  function initCursor() {}
  function setCursorMode() {}

  // ---------------------------
  // Magnetic elements
  // ---------------------------
  function initMagnetic() {
    if (isTouch()) return;
    const magnets = $$('.magnetic');
    magnets.forEach((el) => {
      const strength = parseFloat(el.dataset.strength || '20');
      let bounding = null;

      const onMove = (e) => {
        if (!bounding) bounding = el.getBoundingClientRect();
        const x = e.clientX - (bounding.left + bounding.width / 2);
        const y = e.clientY - (bounding.top + bounding.height / 2);
        el.style.transform = `translate(${x * (strength / 100)}px, ${y * (strength / 100)}px)`;
        // move inner text slightly for extra feel
        const inner = el.querySelector('.btn-round-text, .header-link-inner, .btn-pill-text');
        if (inner) {
          const innerStrength = strength * 0.4;
          inner.style.transform = `translate(${x * (innerStrength / 100)}px, ${y * (innerStrength / 100)}px)`;
        }
      };

      const onLeave = () => {
        el.style.transition = 'transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate(0, 0)';
        const inner = el.querySelector('.btn-round-text, .header-link-inner, .btn-pill-text');
        if (inner) {
          inner.style.transition = 'transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)';
          inner.style.transform = 'translate(0, 0)';
        }
        setTimeout(() => {
          el.style.transition = '';
          if (inner) inner.style.transition = '';
        }, 600);
        bounding = null;
      };

      const onEnter = () => {
        bounding = el.getBoundingClientRect();
        el.style.transition = 'transform 0.15s linear';
        const inner = el.querySelector('.btn-round-text, .header-link-inner, .btn-pill-text');
        if (inner) inner.style.transition = 'transform 0.15s linear';
      };

      el.addEventListener('mouseenter', onEnter);
      el.addEventListener('mousemove', onMove);
      el.addEventListener('mouseleave', onLeave);
      window.addEventListener('scroll', () => { bounding = null; }, { passive: true });
    });
  }

  // ---------------------------
  // Work preview (floating image)
  // ---------------------------
  function initWorkPreview() {
    const list = $('#workList');
    const preview = $('#workPreview');
    const previewImg = $('#workPreviewImage');
    const previewVisual = $('#workPreviewVisual');
    if (!list || !preview || !previewImg || isTouch()) return;

    let px = window.innerWidth / 2;
    let py = window.innerHeight / 2;
    let cx = px;
    let cy = py;
    let active = false;

    const rows = $$('.work-row', list);
    rows.forEach((row) => {
      const img = row.dataset.image;
      if (img) {
        const im = new Image();
        im.src = img;
      }

      row.addEventListener('mouseenter', () => {
        const src = row.dataset.image;
        if (src) {
          if (previewImg.getAttribute('src') !== src) {
            previewImg.style.opacity = '0.6';
            const tmp = new Image();
            tmp.onload = () => {
              previewImg.src = src;
              previewImg.style.opacity = '1';
            };
            tmp.src = src;
          }
        }
        preview.classList.add('is-active');
        active = true;
      });

      row.addEventListener('mouseleave', () => {
        // handled by list leave
      });
    });

    list.addEventListener('mouseleave', () => {
      preview.classList.remove('is-active');
      active = false;
    });

    list.addEventListener('mousemove', (e) => {
      px = e.clientX;
      py = e.clientY;
    });

    const render = () => {
      cx = lerp(cx, px, 0.16);
      cy = lerp(cy, py, 0.16);
      preview.style.left = cx + 'px';
      preview.style.top = cy + 'px';

      // subtle parallax on the image inside
      if (active && previewVisual) {
        const dx = (px - cx) * 0.03;
        const dy = (py - cy) * 0.03;
        previewImg.style.transform = `translate(${dx}px, ${dy}px) scale(1.05)`;
      }
      requestAnimationFrame(render);
    };
    requestAnimationFrame(render);
  }

  // ---------------------------
  // Navigation overlay
  // ---------------------------
  const navOverlay = $('#navOverlay');
  const menuToggle = $('#menuToggle');
  const menuFab = $('#menuFab');
  const navLinks = $$('.nav-link[data-nav-close]');

  function openMenu() {
    if (!navOverlay) return;
    navOverlay.classList.add('is-open');
    navOverlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('nav-open');
    if (lenis) lenis.stop();
    if (menuToggle) { menuToggle.setAttribute('aria-label', 'Close menu'); menuToggle.setAttribute('aria-expanded', 'true'); menuToggle.classList.add('is-active'); }
    if (menuFab) { menuFab.setAttribute('aria-expanded', 'true'); menuFab.classList.add('is-active'); }
  }

  function closeMenu() {
    if (!navOverlay) return;
    navOverlay.classList.remove('is-open');
    navOverlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('nav-open');
    if (lenis) lenis.start();
    if (menuToggle) { menuToggle.setAttribute('aria-label', 'Open menu'); menuToggle.setAttribute('aria-expanded', 'false'); menuToggle.classList.remove('is-active'); }
    if (menuFab) { menuFab.setAttribute('aria-expanded', 'false'); menuFab.classList.remove('is-active'); }
  }

  function toggleMenu() {
    if (!navOverlay) return;
    navOverlay.classList.contains('is-open') ? closeMenu() : openMenu();
  }

  function initMenu() {
    if (!menuToggle || !navOverlay) return;
    const isOpen = () => navOverlay.classList.contains('is-open');
    menuToggle.addEventListener('click', toggleMenu);
    navLinks.forEach((link) => link.addEventListener('click', closeMenu));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) { closeMenu(); menuToggle.focus(); }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 860 && isOpen()) closeMenu();
    });
  }

  // ---------------------------
  // Scroll-based header / FAB
  // ---------------------------
  function initHeaderScroll() {
    const header = $('#siteHeader');
    const hero = $('#hero');
    if (!header) return;
    let lastY = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      const y = window.scrollY;
      const threshold = hero ? Math.max(80, hero.offsetHeight - 120) : window.innerHeight * 0.6;
      const pastHero = y > threshold;
      header.classList.toggle('is-visible', pastHero);

      // hide header on scroll down, show on scroll up after hero
      if (pastHero && window.innerWidth > 860) {
        const goingDown = y > lastY && y > 120;
        header.style.transform = goingDown ? 'translateY(-120%)' : 'translateY(0)';
        header.style.transition = 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)';
      } else {
        header.style.transform = '';
      }
      lastY = y;
      ticking = false;
    };

    window.addEventListener('scroll', () => {
      if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
    }, { passive: true });
    onScroll();
  }

  // ---------------------------
  // Reveal on scroll
  // ---------------------------
  function initReveal() {
    const items = $$('.reveal');
    const show = (el) => el.classList.add('is-inview');

    // Immediately show items already in view (for after preloader)
    const check = () => {
      items.forEach((el) => {
        if (el.classList.contains('is-inview')) return;
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.92) show(el);
      });
    };

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-inview');
            // stagger children
            const children = $$('.service-card, .work-row', entry.target);
            children.forEach((c, i) => { c.style.transitionDelay = (i * 0.06) + 's'; });
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

      items.forEach((el) => io.observe(el));
    } else {
      items.forEach(show);
    }

    window.addEventListener('app:ready', () => {
      // hero text reveal
      $$('.hero .line-inner').forEach((el) => el.parentElement.classList.add('is-inview'));
      // trigger a pass
      setTimeout(check, 100);
    });
  }

  // ---------------------------
  // Hero parallax
  // ---------------------------
  function initHeroParallax() {
    const media = $('#heroParallax');
    const hero = $('#hero');
    if (!media || !hero || reduceMotion()) return;

    let current = 0;
    let target = 0;
    const updateTarget = () => {
      const rect = hero.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.bottom < -50 || rect.top > vh + 50) return;
      const progress = (vh - rect.top) / (vh + rect.height);
      target = (progress - 0.5) * 70;
    };
    const raf = () => {
      updateTarget();
      current = lerp(current, target, 0.08);
      media.style.transform = `translate3d(0, ${current}px, 0) scale(1.02)`;
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  }

  // ---------------------------
  // Name marquee
  // ---------------------------
  function initNameMarquee() {
    const track = $('#nameMarquee');
    if (!track || reduceMotion()) return;
    // Native <marquee> handles its own infinite horizontal loop.
    if (track.tagName && track.tagName.toLowerCase() === 'marquee') return;

    let x = 0;
    let speed = 0.55; // px per frame at 60fps baseline
    let last = null;
    let paused = false;

    // measure one segment width (first item)
    const first = track.children[0];
    if (!first) return;
    let segmentWidth = first.getBoundingClientRect().width;

    const recalc = () => {
      segmentWidth = first.getBoundingClientRect().width;
    };
    window.addEventListener('resize', recalc);

    // subtle speed modulation on scroll
    let scrollVelocity = 0;
    let lastScrollY = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      scrollVelocity = (y - lastScrollY) * 0.15;
      lastScrollY = y;
    }, { passive: true });

    const step = (ts) => {
      if (last === null) last = ts;
      const dt = Math.min(ts - last, 40);
      last = ts;
      const factor = dt / 16.666;
      // base speed + scroll influence, decay scroll influence
      const boost = clamp(scrollVelocity, -5, 5);
      x -= (speed + Math.abs(boost) * 0.35) * factor;
      scrollVelocity *= 0.94;
      if (Math.abs(x) >= segmentWidth) {
        x += segmentWidth;
      }
      track.style.transform = `translate3d(${x}px, 0, 0)`;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------------------------
  // Services/paragraph line reveal setup
  // ---------------------------
  function initLineReveals() {
    // Split certain headings into line-wrap/line-inner if not already done
    // (our markup already has them; this ensures they trigger on view)
    const groups = $$('.intro-heading, .contact-heading');
    groups.forEach((g) => {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-inview');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.2 });
      io.observe(g);
    });
  }

  // ---------------------------
  // Parallax for about image
  // ---------------------------
  function initAboutParallax() {
    const wraps = $$('.parallax-wrap');
    if (!wraps.length || reduceMotion()) return;

    const update = () => {
      const vh = window.innerHeight;
      wraps.forEach((wrap) => {
        const img = wrap.querySelector('.parallax-img');
        if (!img) return;
        const r = wrap.getBoundingClientRect();
        if (r.bottom < -50 || r.top > vh + 50) return;
        const progress = (vh - r.top) / (vh + r.height); // 0..1
        const shift = (progress - 0.5) * -60; // px
        img.style.transform = `translate3d(0, ${shift}px, 0) scale(1.02)`;
      });
    };

    let ticking = false;
    window.addEventListener('scroll', () => {
      if (!ticking) { requestAnimationFrame(() => { update(); ticking = false; }); ticking = true; }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  // ---------------------------
  // Marquee (bottom)
  // ---------------------------
  function initMarquee() {
    const track = $('#marqueeTrack');
    if (!track || reduceMotion()) return;

    let x = 0;
    let last = null;
    const speed = 0.6;
    const first = track.children[0];
    if (!first) return;
    let segW = first.getBoundingClientRect().width;

    const recalc = () => { segW = first.getBoundingClientRect().width; };
    window.addEventListener('resize', recalc);

    let scrollVelocity = 0;
    let lastScrollY = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      scrollVelocity = y - lastScrollY;
      lastScrollY = y;
    }, { passive: true });

    const step = (ts) => {
      if (last === null) last = ts;
      const dt = Math.min(ts - last, 40);
      last = ts;
      const factor = dt / 16.666;
      const dir = 1; // move left
      const boost = clamp(Math.abs(scrollVelocity) * 0.05, 0, 4);
      scrollVelocity *= 0.9;
      x -= (speed + boost) * factor * dir;
      if (Math.abs(x) >= segW) x += segW;
      track.style.transform = `translate3d(${x}px, 0, 0)`;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }


  // ---------------------------
  // Services stacked cards (scroll-driven, section-only)
  // ---------------------------



  /* ----------------------------------------
     Certificates carousel (scoped to #certificates only)
  ---------------------------------------- */
  const initCertCarousel = () => {
    const root = document.getElementById('certificates');
    if (!root || root.dataset.carouselReady === 'true') return;
    const viewport = root.querySelector('[data-cert-viewport]');
    const slides = Array.from(root.querySelectorAll('[data-cert-slide]'));
    const prevBtn = root.querySelector('[data-cert-prev]');
    const nextBtn = root.querySelector('[data-cert-next]');
    const dots = Array.from(root.querySelectorAll('[data-cert-dot]'));
    if (!viewport || slides.length === 0) return;
    root.dataset.carouselReady = 'true';

    let current = 0;
    let timer = null;
    let pointerDown = false;
    let dragging = false;
    let startX = 0;
    let deltaX = 0;
    let pointerId = null;

    const mod = (n, m) => ((n % m) + m) % m;
    const layout = () => {
      const total = slides.length;
      const w = viewport.clientWidth;
      const isMobile = window.innerWidth <= 700;
      const offset = isMobile ? Math.min(w * 0.28, 150) : Math.min(w * 0.24, 260);
      const sideScale = 0.8;

      slides.forEach((slide, i) => {
        let d = i - current;
        if (d > total / 2) d -= total;
        if (d < -total / 2) d += total;
        const abs = Math.abs(d);
        let x = d * offset;
        let scale = sideScale;
        let opacity = 0.55;
        let z = 10;
        let blur = 0.35;

        if (abs === 0) { x = 0; scale = 1; opacity = 1; z = 30; blur = 0; }
        else if (abs === 1) { scale = sideScale; opacity = isMobile ? 0.45 : 0.62; z = 20; blur = 0.15; x = d * offset; }
        else { scale = 0.72; opacity = 0; z = 1; blur = 1; x = d * offset * 1.1; }

        slide.style.transform = 'translateX(calc(-50% + ' + x + 'px)) scale(' + scale + ')';
        slide.style.opacity = String(opacity);
        slide.style.zIndex = String(z);
        slide.style.filter = blur ? 'blur(' + blur + 'px)' : 'none';
        slide.classList.toggle('is-active', abs === 0);
        slide.classList.toggle('is-prev', d === -1);
        slide.classList.toggle('is-next', d === 1);
        slide.setAttribute('aria-hidden', abs === 0 ? 'false' : 'true');
        slide.querySelectorAll('a, button').forEach((el) => { if (abs === 0) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', '-1'); });
      });
      dots.forEach((dot, i) => {
        const active = i === current;
        dot.classList.toggle('is-active', active);
        dot.setAttribute('aria-current', active ? 'true' : 'false');
      });
    };

    const goTo = (index) => { current = mod(index, slides.length); layout(); };
    const next = () => goTo(current + 1);
    const prev = () => goTo(current - 1);
    const stopAuto = () => { if (timer) { clearInterval(timer); timer = null; } };
    const startAuto = () => { stopAuto(); if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; timer = setInterval(() => { if (!pointerDown && !document.hidden) next(); }, 4500); };

    if (prevBtn) prevBtn.addEventListener('click', () => { prev(); startAuto(); });
    if (nextBtn) nextBtn.addEventListener('click', () => { next(); startAuto(); });
    dots.forEach((dot, i) => dot.addEventListener('click', () => { goTo(i); startAuto(); }));

    slides.forEach((slide, i) => {
      slide.addEventListener('click', (e) => {
        if (dragging || i === current) return;
        e.preventDefault();
        goTo(i); startAuto();
      });
    });

    viewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      pointerDown = true; dragging = false; startX = e.clientX; deltaX = 0; pointerId = e.pointerId;
      viewport.classList.add('is-dragging');
      try { viewport.setPointerCapture(e.pointerId); } catch (err) {}
      stopAuto();
    });
    viewport.addEventListener('pointermove', (e) => {
      if (!pointerDown) return;
      deltaX = e.clientX - startX;
      if (Math.abs(deltaX) > 8) dragging = true;
    });
    const endDrag = () => {
      if (!pointerDown) return;
      pointerDown = false;
      viewport.classList.remove('is-dragging');
      if (pointerId !== null) { try { if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId); } catch (err) {} }
      pointerId = null;
      const threshold = Math.min(90, viewport.clientWidth * 0.16);
      if (deltaX > threshold) prev();
      else if (deltaX < -threshold) next();
      const wasDragging = dragging;
      deltaX = 0; dragging = false;
      if (wasDragging) {
        const cancelClick = (ev) => { ev.preventDefault(); ev.stopPropagation(); viewport.removeEventListener('click', cancelClick, true); };
        viewport.addEventListener('click', cancelClick, true);
        setTimeout(() => viewport.removeEventListener('click', cancelClick, true), 0);
      }
      startAuto();
    };
    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', endDrag);
    viewport.addEventListener('pointerleave', endDrag);

    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); startAuto(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); startAuto(); }
    });
    root.addEventListener('mouseenter', stopAuto);
    root.addEventListener('mouseleave', startAuto);
    root.addEventListener('focusin', stopAuto);
    root.addEventListener('focusout', startAuto);
    window.addEventListener('resize', () => { layout(); }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopAuto(); else startAuto(); });

    layout();
    startAuto();
  };

  /* ----------------------------------------
     Contact form (Resend backend + mailto fallback)
  ---------------------------------------- */
  const initContactForm = () => {
    const form = document.getElementById('contactForm');
    if (!form || form.dataset.ready === 'true') return;
    form.dataset.ready = 'true';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (document.getElementById('contactName')?.value || '').trim();
      const email = (document.getElementById('contactEmail')?.value || '').trim();
      const phone = (document.getElementById('contactPhone')?.value || '').trim();
      const message = (document.getElementById('contactMessage')?.value || '').trim();

      const btn = form.querySelector('.contact-send-btn');
      const btnLabel = btn ? btn.querySelector('span') : null;
      const note = form.querySelector('.contact-form-note');
      const defaultNote = note ? note.textContent : '';

      const openMailto = () => {
        const subject = encodeURIComponent('New enquiry from portfolio website');
        const body = encodeURIComponent(
          'Name: ' + name + '\n' +
          'Email: ' + email + '\n' +
          'Contact number: ' + phone + '\n\n' +
          'Message:\n' + message
        );
        window.location.href = 'mailto:krishnapriyapaiv@gmail.com?subject=' + subject + '&body=' + body;
      };

      if (btn) btn.disabled = true;
      if (btnLabel) btnLabel.textContent = 'Sending...';
      if (note) note.textContent = 'Sending your message...';

      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, phone, message })
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          // Static server without backend route: fall back to mailto
          if (note) note.textContent = 'Opening your email app to send this message...';
          openMailto();
          if (note) setTimeout(() => { note.textContent = defaultNote; }, 5000);
          return;
        }
        const data = await res.json();
        if (res.ok && data.ok) {
          form.reset();
          if (note) note.textContent = 'Thank you! Your message has been sent.';
        } else {
          if (note) note.textContent = (data && data.error) ? data.error + ' Opening your email app as backup.' : 'Opening your email app as backup.';
          openMailto();
        }
      } catch (err) {
        if (note) note.textContent = 'Opening your email app as backup...';
        openMailto();
      } finally {
        if (btn) btn.disabled = false;
        if (btnLabel) btnLabel.textContent = 'Send to mail';
        if (note) {
          setTimeout(() => { note.textContent = defaultNote; }, 6000);
        }
      }
    });
  };
  function initServicesStack() {
    const section = $('#about-detail');
    const stack = $('#servicesStack');
    const viewport = stack ? $('.services-stack-viewport', stack) : null;
    const cards = stack ? $$('[data-service-card]', stack) : [];
    const dots = section ? $$('[data-service-dot]', section) : [];
    if (!section || !stack || !viewport || cards.length < 2) return;
    if (stack.dataset.stackReady === 'true') return;
    stack.dataset.stackReady = 'true';

    let st = null;
    let resizeTimer = 0;
    let lastWidth = window.innerWidth;

    const setDots = (idx) => {
      dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
    };

    const clearStyles = () => {
      if (st) { st.kill(); st = null; }
      stack.classList.remove('is-stacked');
      stack.style.height = '';
      viewport.style.position = '';
      viewport.style.top = '';
      viewport.style.height = '';
      viewport.style.left = '';
      viewport.style.width = '';
      cards.forEach((card) => {
        card.style.transform = '';
        card.style.opacity = '';
        card.style.zIndex = '';
        card.style.boxShadow = '';
        card.style.pointerEvents = '';
        card.style.position = '';
        card.style.left = '';
        card.style.top = '';
        card.style.width = '';
        card.style.height = '';
      });
      setDots(0);
    };

    // Phones/tablets: CSS sticky holds the deck in place (no pin jitter on touch
    // scrolling) while the timeline slides each card over the previous one.
    const setupCompact = (gsap, ScrollTrigger, vh, cardH) => {
      const last = cards.length - 1;
      const deckH = cardH + last * 8;
      const barH = 64;
      const peek = 48; // room for receding cards above the deck
      const stickyTop = Math.round(Math.max(barH + peek, (vh + barH - deckH) / 2));
      const step = Math.round(clamp(vh * 0.55, 260, 480));
      const distance = step * last;

      stack.style.height = (deckH + distance) + 'px';
      viewport.style.position = 'sticky';
      viewport.style.top = stickyTop + 'px';
      viewport.style.height = deckH + 'px';

      cards.forEach((card, i) => {
        card.style.height = cardH + 'px';
        gsap.set(card, { y: i ? deckH + 24 : 0, scale: 1, opacity: i ? 0 : 1, zIndex: 100 + i, transformOrigin: '50% 0%' });
      });
      setDots(0);

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          id: 'services-stack',
          trigger: stack,
          start: 'top top+=' + stickyTop,
          end: '+=' + distance,
          scrub: 0.4,
          onUpdate: (self) => setDots(Math.round(self.progress * last))
        }
      });
      st = tl.scrollTrigger;

      for (let i = 1; i <= last; i++) {
        const at = i - 1;
        tl.to(cards[i], { opacity: 1, duration: 0.12 }, at);
        tl.to(cards[i], { y: i * 8, duration: 1 }, at);
        for (let j = 0; j < i; j++) {
          const depth = i - j;
          tl.to(cards[j], { y: i * 8 - depth * 14, scale: 1 - depth * 0.04, duration: 1 }, at);
        }
      }

      ScrollTrigger.refresh();
    };

    const setup = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isCompact = vw <= 980;
      const canAnimate = !reduceMotion() && window.gsap && window.ScrollTrigger;
      if (!canAnimate) {
        clearStyles();
        if (window.ScrollTrigger && typeof window.ScrollTrigger.refresh === 'function') {
          // keep other triggers intact; only refresh layout
          window.ScrollTrigger.refresh();
        }
        return;
      }

      const gsap = window.gsap;
      const ScrollTrigger = window.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);

      // Clean previous state before measuring
      clearStyles();
      stack.classList.add('is-stacked');
      const stickyTop = Math.round(clamp(vh * 0.16, 96, 150));

      // Measure tallest card
      let cardH = 0;
      cards.forEach((card) => {
        card.style.position = 'absolute';
        card.style.left = '0';
        card.style.top = '0';
        card.style.width = '100%';
        card.style.transform = 'none';
        card.style.opacity = '1';
        cardH = Math.max(cardH, card.offsetHeight);
      });

      if (isCompact) {
        setupCompact(gsap, ScrollTrigger, vh, cardH);
        return;
      }

      const viewportH = Math.max(Math.round(clamp(vh * 0.68, 480, 700)), cardH + 24);
      viewport.style.position = 'relative';
      viewport.style.top = '0px';
      viewport.style.height = viewportH + 'px';

      const step = Math.round(clamp(vh * 0.52, 340, 560));
      // stack height provides scroll distance; viewport is pinned by ScrollTrigger
      stack.style.height = (viewportH + step * (cards.length - 1)) + 'px';

      // Initial visual state: stacked with slight offsets
      cards.forEach((card, i) => {
        gsap.set(card, {
          y: i * 14,
          scale: 1 - i * 0.015,
          opacity: i === 0 ? 1 : 0.55,
          zIndex: 100 + i,
          boxShadow: i === 0 ? '0 24px 70px rgba(28,29,32,0.14)' : '0 12px 30px rgba(28,29,32,0.06)',
          transformOrigin: '50% 80%'
        });
        card.style.pointerEvents = i === 0 ? 'auto' : 'none';
      });
      setDots(0);

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          id: 'services-stack',
          trigger: stack,
          start: 'top top+=' + stickyTop,
          end: () => '+=' + (step * (cards.length - 1)),
          pin: viewport,
          pinSpacing: false, // stack height already provides the scroll room
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const idx = Math.min(cards.length - 1, Math.round(self.progress * (cards.length - 1)));
            setDots(idx);
            cards.forEach((card, i) => { card.style.pointerEvents = (i === idx) ? 'auto' : 'none'; });
          }
        }
      });
      st = tl.scrollTrigger;

      // Build overlapping reveals: each next card rises over the previous; previous recedes slightly
      for (let i = 1; i < cards.length; i++) {
        const label = 'card' + i;
        tl.addLabel(label, (i - 1));

        // incoming card slides up from behind and overlaps
        tl.fromTo(cards[i],
          { y: viewportH * 0.72 + (i * 10), scale: 0.9, opacity: 0.35, boxShadow: '0 12px 30px rgba(28,29,32,0.06)' },
          { y: i * 8, scale: 1, opacity: 1, boxShadow: '0 24px 70px rgba(28,29,32,0.14)', duration: 1 },
          label
        );

        // previous card recedes slightly and stays behind
        tl.to(cards[i - 1],
          { y: -26 - ((i - 1) * 8), scale: 0.955 - ((i - 1) * 0.01), opacity: 0.92, boxShadow: '0 12px 30px rgba(28,29,32,0.08)', duration: 1 },
          label
        );

        // keep earlier cards subtly layered
        for (let j = 0; j < i - 1; j++) {
          tl.to(cards[j], { y: -34 - (j * 6), scale: 0.94 - (j * 0.01), opacity: 0.86, duration: 1 }, label);
        }
      }

      ScrollTrigger.refresh();
    };

    const onResize = () => {
      // Mobile address bar show/hide only changes height: don't rebuild mid-scroll
      const width = window.innerWidth;
      if (width === lastWidth && width <= 980) return;
      lastWidth = width;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        // allow rebuild on breakpoint changes
        stack.dataset.stackReady = 'false';
        setup();
        stack.dataset.stackReady = 'true';
      }, 150);
    };

    setup();
    window.addEventListener('resize', onResize);
    window.addEventListener('load', () => { setup(); }, { once: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { setup(); }).catch(() => {});
    }
  }

  // ---------------------------
  // Local time (Amsterdam)
  // ---------------------------
  function initLocalTime() {
    const el = $('#localTime');
    if (!el) return;
    const fmt = () => {
      try {
        const now = new Date();
        const str = now.toLocaleTimeString('en-GB', {
          timeZone: 'Europe/Amsterdam',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });
        el.textContent = str.replace(':', ':') + ' ';
      } catch (e) {
        const d = new Date();
        el.textContent = d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
      }
    };
    fmt();
    setInterval(fmt, 1000 * 15);
  }

  // ---------------------------
  // Button fill hover (follow mouse for round buttons)
  // ---------------------------
  function initButtonFill() {
    const buttons = $$('.btn-round');
    buttons.forEach((btn) => {
      const fill = btn.querySelector('.btn-round-fill');
      if (!fill) return;
      btn.addEventListener('mouseenter', (e) => {
        const r = btn.getBoundingClientRect();
        const y = e.clientY - r.top;
        // enter from top or bottom
        fill.style.transition = 'none';
        fill.style.transform = y < r.height / 2 ? 'translateY(-100%)' : 'translateY(100%)';
        requestAnimationFrame(() => {
          fill.style.transition = 'transform 0.55s cubic-bezier(0.76, 0, 0.24, 1)';
          fill.style.transform = 'translateY(0)';
        });
      });
      btn.addEventListener('mouseleave', (e) => {
        const r = btn.getBoundingClientRect();
        const y = e.clientY - r.top;
        fill.style.transition = 'transform 0.55s cubic-bezier(0.76, 0, 0.24, 1)';
        fill.style.transform = y < r.height / 2 ? 'translateY(-100%)' : 'translateY(100%)';
      });
    });
  }

  // ---------------------------
  // Nav link hover animation
  // ---------------------------
  function initNavLinkHover() {
    $$('.nav-link').forEach((link) => {
      link.addEventListener('mouseenter', () => link.classList.add('is-hover'));
      link.addEventListener('mouseleave', () => link.classList.remove('is-hover'));
    });
  }

  // ---------------------------
  // Project cards: tap to open/close on touch screens (desktop uses hover)
  // ---------------------------
  function initProjectTap() {
    const noHover = window.matchMedia('(hover: none)');
    $$('.project-card').forEach((card) => {
      const toggle = () => { if (noHover.matches) card.classList.toggle('is-open'); };
      card.addEventListener('click', toggle);
      const title = $('.project-title', card);
      if (title) title.addEventListener('keydown', (e) => {
        if (!noHover.matches || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        toggle();
      });
    });
  }

  // ---------------------------
  // Init
  // ---------------------------
  function init() {
    initReveal();
    initLineReveals();
    initLocalTime();
    initMenu();
    initHeaderScroll();
    initButtonFill();
    initNavLinkHover();
    initSmoothScroll();
    initMagnetic();
    initWorkPreview();
    initHeroParallax();
    initNameMarquee();
    initAboutParallax();
    initContactForm();
    initCertCarousel();
    initServicesStack();
    initProjectTap();
    initMarquee();

    runPreloader().then(() => {
      document.body.classList.add('ready');
      $$('.reveal').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.95) el.classList.add('is-inview');
      });
      $$('.intro-heading, .contact-heading').forEach((el) => el.classList.add('is-inview'));
    });

    window.addEventListener('load', () => {
      $$('.intro-heading, .contact-heading').forEach((el) => el.classList.add('is-inview'));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
