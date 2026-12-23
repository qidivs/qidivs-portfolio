(() => {
  'use strict';
  const data = window.QIDI_CONTENT;
  if (!data || !data.profiles || !data.projects) { console.error('Нет файла content.js'); return; }
  const $ = sel => document.querySelector(sel);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeURL = value => {
    const s = String(value || '').trim();
    if (/^(https:\/\/|mailto:)/i.test(s) || /^(assets\/|\.\/)/.test(s)) return s;
    return '';
  };
  const state = {brand: 'qidivs', category: 'all'};
  const profiles = data.profiles;
  const projects = data.projects;
  const categoryLabel = (brand,category) => (data.categories[brand].find(c=>c[0]===category)||[category,category])[1];
  const filters = new Map();

  function renderCategories(){
    filters.clear();
    const published = projects.filter(p => p.brand === state.brand && p.published !== false);
    if (state.brand === 'qidivs') {
      const groups = projectGroups(published);
      filters.set('all', groups.flatMap(([, items]) => items));
      for (const [label, items] of groups) filters.set(label, items);
    } else {
      filters.set('all', published);
      for (const [key] of data.categories[state.brand]) {
        if (key === 'all' || profiles[state.brand].hiddenCategories?.includes(key)) continue;
        filters.set(key, published.filter(p => p.category === key || p.extra_categories?.includes(key)));
      }
    }
    const count = key => filters.get(key).length;
    const categories = Array.from(filters.keys(), key => [key, categoryLabel(state.brand, key)]);
    $('#sidebar-count').textContent = '/ ' + String(count('all')).padStart(2,'0');
    for (const [selector,isSide] of [['#category-nav',true],['#mobile-category-nav',false]]) {
      $(selector).innerHTML = categories.map(([key,title])=>`<button type="button" class="${key===state.category?'active':''}" data-cat="${esc(key)}" aria-pressed="${key===state.category}">${esc(title)} ${isSide?`<span class="nav-count">${String(count(key)).padStart(2,'0')}</span>`:''}</button>`).join('');
      $(selector).querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>{
        state.category=button.dataset.cat;
        document.querySelectorAll('#category-nav button, #mobile-category-nav button').forEach(filter=>{
          const active=filter.dataset.cat===state.category;
          filter.classList.toggle('active',active);
          filter.setAttribute('aria-pressed',String(active));
        });
        renderProjects();
        if(window.innerWidth<=680)$('#works').scrollIntoView({behavior:reducedMotion.matches ? 'instant' : 'smooth'});
      }));
    }
  }
  const grid = $('#projects-grid');
  function sizeCards(cards) {
    if (!cards.length) return;
    const gap = parseFloat(getComputedStyle(cards[0].parentElement).columnGap);
    // The grid uses 1px rows so each card can reserve its own height and gutter.
    const spans = cards.map(card => Math.ceil(card.getBoundingClientRect().height + gap));
    cards.forEach((card, index) => { card.style.gridRowEnd = 'span ' + spans[index]; });
  }
  const cardSizes = new ResizeObserver(entries => sizeCards(entries.map(entry => entry.target)));

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const revealAnimations = new WeakMap();
  function observeReveals(entries) {
    let delay = 0;
    for (const entry of entries) {
      const {target, isIntersecting, intersectionRatio, intersectionRect, rootBounds} = entry;
      if (!isIntersecting) {
        revealAnimations.get(target)?.cancel();
        revealAnimations.delete(target);
        continue;
      }
      if (reducedMotion.matches || intersectionRatio < .05 || revealAnimations.has(target)) continue;
      const entersAbove = rootBounds && intersectionRect.top < rootBounds.top + 1;
      const offset = Math.min(16, intersectionRect.height / 2) * (entersAbove ? -1 : 1);
      const animation = target.animate(
        [{opacity: 0, transform: `translateY(${offset}px)`}, {opacity: 1, transform: 'none'}],
        {duration: 520, delay, fill: 'backwards', easing: 'cubic-bezier(.22,1,.36,1)'}
      );
      revealAnimations.set(target, animation);
      delay = Math.min(delay + 65, 260);
    }
  }
  const cardReveals = new IntersectionObserver(observeReveals, {threshold: [0, .05]});
  const galleryReveals = new IntersectionObserver(observeReveals, {threshold: [0, .05]});
  const sectionReveals = new IntersectionObserver(observeReveals, {threshold: [0, .05]});

  function projectMeta(p) {
    const category = esc(categoryLabel(p.brand, p.category));
    const year = p.year ? ' / ' + esc(p.year) : '';
    const status = p.status ? ` <span class="project-status">${esc(p.status)}</span>` : '';
    return category + year + status;
  }

  function imageSize(width, height) {
    return width > 0 && height > 0 ? `width="${Number(width)}" height="${Number(height)}"` : '';
  }

  function projectGroups(list) {
    const ongoing = [];
    const years = new Map();
    const undated = [];
    for (const project of list) {
      if (project.status === 'В процессе') {
        ongoing.push(project);
        continue;
      }
      const year = String(project.year || project.date?.slice(0, 4) || '');
      if (!year) {
        undated.push(project);
        continue;
      }
      if (!years.has(year)) years.set(year, []);
      years.get(year).push(project);
    }
    const groups = [];
    if (ongoing.length) groups.push(['В процессе', ongoing]);
    for (const year of [...years.keys()].sort((a, b) => Number(b) - Number(a))) {
      const items = years.get(year);
      // Keep year-only entries in their original slots.
      const dated = items.filter(item => item.date).sort((a, b) => b.date.localeCompare(a.date));
      let index = 0;
      groups.push([year, items.map(item => item.date ? dated[index++] : item)]);
    }
    if (undated.length) groups.push(['Без даты', undated]);
    return groups;
  }

  function projectCard(p, i) {
    const img=safeURL(p.cover_url);
    const placeholder=`<div class="placeholder"><span>${state.brand==='qidivs'?'PROJECT / '+String(i+1).padStart(2,'0'):'ART / '+String(i+1).padStart(2,'0')}</span><strong>${esc((p.cover_title||p.title).replace(/\\n/g,'\n'))}</strong></div>`;
    const cover=img?`<img src="${esc(img)}" alt="${esc(p.title)}" ${imageSize(p.cover_width,p.cover_height)} loading="lazy" class="${/wordmark\.svg/.test(img)?'is-logo':''}"/><template>${placeholder}</template>`:placeholder;
    return `<button type="button" class="project-card" data-id="${esc(p.id)}" aria-label="Открыть проект ${esc(p.title)}"><div class="project-cover" data-theme="${esc(p.cover_theme||'steel')}">${cover}</div><div class="project-title-row"><span class="project-title">${esc(p.title)}</span><span class="project-cta">↗</span></div>${profiles[p.brand].showProjectDescriptions && p.summary ? `<p class="project-summary">${esc(p.summary)}</p>` : ''}<p class="project-meta">${projectMeta(p)}</p></button>`;
  }

  function renderProjects(){
    cardSizes.disconnect();
    cardReveals.disconnect();
    const list = filters.get(state.category);
    $('#project-total').textContent=list.length+' '+(list.length===1?'ПРОЕКТ':list.length>=2&&list.length<=4?'ПРОЕКТА':'ПРОЕКТОВ');
    grid.innerHTML = list.length
      ? `<div class="projects-grid">${list.map(projectCard).join('')}</div>`
      : '<div class="empty-state">Здесь пока нет опубликованных работ.</div>';
    $('#projects-grid').querySelectorAll('.project-cover img').forEach(img=>{
      const showPlaceholder=()=>{
        if(img.isConnected) img.replaceWith(img.nextElementSibling.content);
      };
      img.addEventListener('error',showPlaceholder,{once:true});
      if(img.complete && !img.naturalWidth) showPlaceholder();
    });
    const cards = Array.from(grid.querySelectorAll('.project-card'));
    sizeCards(cards);
    cards.forEach(card=>{
      cardSizes.observe(card);
      cardReveals.observe(card);
      card.addEventListener('click',()=>openProject(card.dataset.id));
    });
  }
  function renderAbout(){
    const p=profiles[state.brand];
    $('#about-name').textContent=p.subtitle||p.label;
    $('#about-text').textContent=p.bio||'';
    $('#about-skills').innerHTML=(p.skills||[]).map(skill=>`<span>${esc(skill)}</span>`).join('');
    $('#about-socials').innerHTML=(p.socials||[]).filter(s=>safeURL(s.url)).map(s=>`<a href="${esc(safeURL(s.url))}" ${/^https:/.test(s.url)?'target="_blank" rel="noopener noreferrer"':''}>${esc(s.label)} <span aria-hidden="true">↗</span></a>`).join('');
  }
  function renderBrand(brand, resetHash=true){
    if(!profiles[brand])return;
    state.brand=brand;state.category='all';
    document.body.classList.toggle('mode-design',brand==='qidivs');
    document.body.classList.toggle('mode-art',brand==='qidi');
    document.title=brand==='qidivs'?'QIDIVS — 3D & Design':'qqqiiidddiii — Illustration Portfolio';
    $('#sidebar-role').textContent=profiles[brand].label;
    $('#intro-role').textContent=profiles[brand].label;
    $('#topbar-eyebrow').textContent=profiles[brand].kicker;
    $('#page-heading').textContent=profiles[brand].tagline;
    $('#intro-description').textContent=profiles[brand].description;
    $('#intro-brand .text-brand').hidden = brand !== 'qidivs';
    $('#intro-brand .art-title').hidden = brand !== 'qidi';
    document.querySelectorAll('.switch-button').forEach(b=>{const active=b.dataset.portfolio===brand;b.classList.toggle('is-active',active);b.setAttribute('aria-pressed',String(active));});
    renderCategories();renderProjects();renderAbout();
    sectionReveals.disconnect();
    document.querySelectorAll('.intro > *, .about-sticky > *, .section-heading, .contact > *')
      .forEach(element => {
        revealAnimations.get(element)?.cancel();
        revealAnimations.delete(element);
        sectionReveals.observe(element);
      });
    // URL changes make the portfolio mode shareable and work on refresh
    if(resetHash){ const u=new URL(location.href);u.searchParams.set('portfolio',brand);history.replaceState(null,'',u.pathname+u.search+u.hash); }
  }
  function mediaHTML(m, index){
    const src=safeURL(m.url);if(!src)return '';
    const cap=m.caption?`<p class="media-caption">${esc(m.caption)}</p>`:'';
    if(m.type==='video'||/\.(mp4|webm)(\?.*)?$/i.test(src))return `<figure><video src="${esc(src)}" controls preload="metadata" playsinline></video>${cap}</figure>`;
    if(m.type==='youtube' || /(?:youtu\.be\/|youtube\.com\/watch\?v=|youtube\.com\/embed\/)/.test(src)){
      const mm=src.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([\w-]{11})/);
      if(mm)return `<figure><iframe src="https://www.youtube-nocookie.com/embed/${esc(mm[1])}" title="Видео проекта" allowfullscreen loading="lazy"></iframe>${cap}</figure>`;
    }
    const label = m.caption || `Изображение ${index + 1}`;
    return `<figure data-index="${index}"><button type="button" class="gallery-zoom" aria-label="Увеличить: ${esc(label)}"><img src="${esc(src)}" alt="${esc(label)}" ${imageSize(m.width,m.height)} loading="lazy"/></button>${cap}</figure>`;
  }
  function orientation(width, height) {
    if (width === height && width > 0) return 'square';
    return height > width ? 'portrait' : 'landscape';
  }

  function galleryHTML(media) {
    const groups = {landscape: [], portrait: [], square: []};
    media.forEach((item, index) => groups[orientation(item.width, item.height)].push(mediaHTML(item, index)));
    return Object.entries(groups).map(([shape, figures]) =>
      `<div class="gallery-group" data-shape="${shape}">${figures.join('')}</div>`
    ).join('');
  }

  function openProject(id){
    const p=projects.find(x=>x.id===id&&x.published!==false);if(!p)return;
    if(p.brand!==state.brand)renderBrand(p.brand,false);
    $('#modal-brand').textContent='PROJECT DETAIL / '+(p.brand==='qidi'?'QIDI':'QIDIVS');
    let media=(p.media||[]).filter(m=>m&&m.url);
    if(!media.length&&p.cover_url)media=[{url:p.cover_url,type:'image'}];
    const showDetails = profiles[p.brand].showProjectDescriptions;
    const tools = (p.tools || []).map(tool => `<span>${esc(tool)}</span>`).join('');
    const details = showDetails ? `
      <div class="dialog-info">
        <div class="project-copy">
          ${p.description ? `<section><h3>О проекте</h3><p>${esc(p.description)}</p></section>` : ''}
          ${p.note ? `<p class="project-note">${esc(p.note)}</p>` : ''}
          ${p.contribution ? `<section><h3>Мой вклад</h3><p>${esc(p.contribution)}</p></section>` : ''}
        </div>
        ${tools ? `<section><h3>Инструменты</h3><div class="dialog-tags">${tools}</div></section>` : ''}
      </div>` : '';
    $('#modal-content').innerHTML = `
      <article class="dialog-content">
        <div class="section-index">${projectMeta(p)}</div>
        <h2 id="modal-title">${esc(p.title)}</h2>
        ${details}
        ${media.length ? `<div class="dialog-gallery">${galleryHTML(media)}</div>` : ''}
      </article>`;
    const dialog = $('#project-dialog');
    dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelectorAll('#modal-title, .dialog-info, figure').forEach(el => galleryReveals.observe(el));
    const u=new URL(location.href);u.searchParams.set('portfolio',p.brand);u.searchParams.set('project',p.id);history.replaceState(null,'',u.pathname+u.search+u.hash);
  }
  const viewer = $('#image-viewer');
  const viewerImage = viewer.querySelector('img');
  $('#modal-content').addEventListener('load', event => {
    const img = event.target;
    if (img.matches('.gallery-zoom img')) {
      const figure = img.closest('figure');
      const shape = orientation(img.naturalWidth, img.naturalHeight);
      if (figure.parentElement.dataset.shape !== shape) {
        const group = $('#modal-content').querySelector(`[data-shape="${shape}"]`);
        const next = Array.from(group.children).find(item => Number(item.dataset.index) > Number(figure.dataset.index));
        group.insertBefore(figure, next || null);
      }
    }
  }, true);
  $('#modal-content').addEventListener('click', event => {
    const button = event.target.closest('.gallery-zoom');
    if (!button) return;
    const img = button.querySelector('img');
    viewerImage.src = img.currentSrc || img.src;
    viewerImage.alt = img.alt;
    viewer.showModal();
  });
  function enableDismiss(dialog, button) {
    async function dismiss() {
      if (!dialog.open || dialog.hasAttribute('data-closing')) return;
      dialog.setAttribute('data-closing', '');
      if (!reducedMotion.matches) {
        const exit = dialog.animate([{opacity: 1}, {opacity: 0, transform: 'translateY(6px)'}],
          {duration: 250, easing: 'ease-in'});
        await exit.finished;
      }
      dialog.close();
      dialog.removeAttribute('data-closing');
    }
    button.addEventListener('click', dismiss);
    dialog.addEventListener('click', event => { if (event.target === dialog) dismiss(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  }
  enableDismiss(viewer, viewer.querySelector('button'));
  enableDismiss($('#project-dialog'), $('#dialog-close'));
  viewer.addEventListener('close', () => { if (!viewer.open) viewerImage.removeAttribute('src'); });
  $('#project-dialog').addEventListener('close',()=>{
    if($('#project-dialog').open)return;
    galleryReveals.disconnect();
    $('#modal-content').replaceChildren();
    const u=new URL(location.href);
    u.searchParams.delete('project');
    history.replaceState(null,'',u.pathname+u.search+u.hash);
  });
  document.querySelectorAll('.switch-button').forEach(button=>button.addEventListener('click',()=>renderBrand(button.dataset.portfolio)));
  $('#sidebar-year').textContent=new Date().getFullYear();
  const params=new URLSearchParams(location.search);
  renderBrand(params.get('portfolio')==='qidi'?'qidi':'qidivs',false);
  if(params.get('project'))openProject(params.get('project'));
})();
