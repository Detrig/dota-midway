(() => {
  const GAME = window.MIDWAY;
  const RUNS = window.MIDWAY_RUNS;
  const guide = window.MIDWAY_GUIDE;
  const $ = (selector) => document.querySelector(selector);
  const catalogue = $('#hero-list');
  const detail = $('#hero-detail');
  const dialog = $('#dialog');
  const dialogContent = $('#dialog-content');
  const asset = (key) => 'assets/' + key + '.png';
  const displayNumber = new Intl.NumberFormat('ru-RU');
  const signedNumber = new Intl.NumberFormat('ru-RU', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const tierBadge = (tier) => '<span class="tier tier-' + tier.toLowerCase() +
    '" aria-label="Тир ' + tier + '">' + tier + '</span>';
  const coin = (cost) => cost == null ? '' : '<span class="price" aria-label="Золото: ' + displayNumber.format(cost) +
    '"><span aria-hidden="true">◆</span> ' + displayNumber.format(cost) + '</span>';
  const percent = (value) => displayNumber.format(value) + '%';
  const nameSearch = (str) => str.toLowerCase().replace(/ё/g, 'е').trim();
  const tiers = guide.tierOrder;
  const tierTitles = { S: 'Лидеры', A: 'Сильные', B: 'Средние', C: 'Ниже среднего' };
  const shopCategories = { items: 'Предметы', relics: 'Реликвии', all: 'Все предметы', ranks: 'Тиры 3+' };
  const difficulties = [['3+', '3 и выше'], ['3', '3'], ['4', '4'], ['5', '5'], ['6+', '6 и выше']];
  const pools = { main: 'Main pool', flex: 'Flex pool' };
  const heroAliases = {
    arc_warden: 'арк варден', axe: 'акс', bex: 'бекс богг', crystal_maiden: 'цм кристал мейден', dark_seer: 'дарк сир',
    dawnbreaker: 'донбрейкер', dazzle: 'дазл даззл', gyrocopter: 'гиро гирокоптер', hoodwink: 'худвинк', invoker: 'инвокер',
    keeper_of_the_light: 'котл кипер', kez: 'кез', kunkka: 'кунка', largo: 'ларго', legion_commander: 'легионка легион командер',
    lina: 'лина', marci: 'марси', mars: 'марс', mirana: 'мирана потма', muerta: 'муэрта', oracle: 'оракл',
    shredder: 'тимбер тимберсо', snapfire: 'снэпфайр бабка', sniper: 'снайпер снайп', spirit_breaker: 'бара спирит брейкер',
    techies: 'течис минер', troll_warlord: 'тролль варлорд', ursa: 'урса', venomancer: 'веномансер веноманчер веном веник',
    void_spirit: 'войд спирит', windrunner: 'ветрянка виндрангер виндрейнджер вр',
  };

  const route = new URLSearchParams(location.hash.slice(1));
  let hero = GAME.heroes.find((entry) => entry.id === route.get('hero')) ||
    GAME.heroes.find((entry) => entry.id === 'venomancer');
  let souvenirs = guide.getSouvenirs(hero);
  const defaultSouvenir = () => souvenirs.find((entry) => entry.runCount) || souvenirs[0];
  const linkedSouvenir = route.get('focus') || route.getAll('souvenir').at(-1);
  let picked = souvenirs.find((entry) => entry.id === linkedSouvenir) ||
    souvenirs.find((entry) => entry.ability?.id === route.get('ability')) || defaultSouvenir();
  let heroQuery = '';
  let souvenirView = 'souvenirs';
  let souvenirPool = 'all';
  let moreSouvenirs = false;
  let shopCategory = 'items';
  let damageMetric = 'boss';
  let damageScope = 'all';
  let page = route.get('page') === 'teams' ? 'teams' : 'heroes';
  let teamDifficulty = difficulties.find(([id]) => id === route.get('difficulty'))?.[0] || '3+';
  let visibleTeams = 12;
  let fade;
  let revision = 0;

  function setRoute() {
    const current = new URLSearchParams({ hero: hero.id, souvenir: picked.id });
    if (page === 'teams') {
      current.set('page', page);
      current.set('difficulty', teamDifficulty);
    }
    history.replaceState(null, '', '#' + current.toString());
  }

  function drawRoster() {
    const heroes = GAME.heroes.filter((entry) =>
      nameSearch(entry.name + ' ' + (heroAliases[entry.id] || '')).includes(nameSearch(heroQuery)));
    $('#hero-count').textContent = heroQuery ? heroes.length + ' / ' + GAME.heroes.length : GAME.heroes.length;
    catalogue.innerHTML = tiers.map((tier) => {
      const rows = heroes.filter((entry) => entry.tier === tier).sort((a, b) => b.score - a.score);
      if (!rows.length) return '';
      return '<section class="roster-group" aria-label="Тир ' + tier + '"><div class="tier-heading">' +
        tierBadge(tier) + '<span>' + tierTitles[tier] + '</span></div><div class="hero-grid">' +
        rows.map((entry) => '<button class="hero-card' + (entry.id === hero.id ? ' is-selected' : '') +
          '" type="button" aria-pressed="' + (entry.id === hero.id) + '" data-hero="' + entry.id +
          '" title="' + escape(entry.name + ' · ' + percent(entry.winRate) + ' побед') + '">' +
          '<img src="' + asset('hero-' + entry.id) + '" alt="" width="256" height="144">' +
          '<span>' + escape(entry.name) + '</span></button>').join('') + '</div></section>';
    }).join('') || '<p class="empty">Герой не найден.</p>';
  }

  function drawHero() {
    detail.setAttribute('aria-label', 'Сувениры, лавка и сборка для ' + hero.name);
    detail.innerHTML =
      '<div class="detail-grid">' +
        '<section class="panel detail-panel" id="souvenirs" aria-labelledby="souvenir-title">' +
        '<div class="panel-heading"><h2 id="souvenir-title">Сувениры</h2>' +
        '<span class="panel-meta">' + souvenirs.length + '</span></div>' +
        '<div class="subnav" id="souvenir-tabs" aria-label="Тип усилений">' +
        '<button type="button" data-view="souvenirs" aria-pressed="true">Сувениры</button>' +
        '<button type="button" data-view="augments" aria-pressed="false">Примочки</button></div>' +
        '<div id="souvenir-list" class="souvenir-list"></div></section>' +
        '<section class="panel detail-panel" id="shop" aria-labelledby="shop-title">' +
        '<div class="panel-heading"><h2 id="shop-title">Лавка</h2><span id="shop-count" class="panel-meta"></span></div>' +
        '<div class="subnav shop-tabs" aria-label="Разделы лавки">' +
        Object.entries(shopCategories).map(([id, title]) =>
          '<button type="button" data-category="' + id + '" aria-pressed="' + (id === shopCategory) + '">' +
          title + '</button>').join('') + '</div>' +
        '<div id="shop-items" class="shop-content"></div></section>' +
      '</div><section class="panel build" id="build" aria-labelledby="build-title"></section>';
    drawSouvenirs();
    drawShop();
    drawBuild();
  }

  function drawTeamPage() {
    const { teams, total } = guide.getTeams(teamDifficulty);
    const controls = difficulties.map(([id, title]) =>
      '<button type="button" data-team-difficulty="' + id + '" aria-pressed="' + (teamDifficulty === id) + '">' +
      title + '</button>').join('');
    const list = teams.slice(0, visibleTeams).map(({ lineup, wins, highest, commonLevel, bossMs, bossReports, url }) => {
      const members = lineup.map((id) => GAME.heroes.find((entry) => entry.id === id));
      const time = bossMs ? Math.round(bossMs / 1000) : 0;
      const clock = Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
      return '<li class="team-card"><div class="team-lineup">' + members.map((member) =>
        '<button class="team-hero" type="button" data-hero="' + member.id + '"><img src="' + asset('hero-' + member.id) +
        '" width="256" height="144" loading="lazy" alt=""><span>' + escape(member.name) + '</span></button>').join('') +
        '</div><div class="team-evidence"><strong>Побед · ' + displayNumber.format(wins) + '</strong>' +
        '<span>Макс. сложность ' + highest + '</span>' +
        (bossMs ? '<span title="Медиана по ' + bossReports + ' отчётам">Кольяччи ' + clock + ' · сл. ' + commonLevel + '</span>' : '') +
        '<a href="' + escape(url) + '" target="_blank" rel="noopener">Отчёт ↗</a></div></li>';
    }).join('');
    detail.setAttribute('aria-label', 'Команды на четыре игрока');
    detail.innerHTML = '<section class="panel team-panel" aria-labelledby="team-title">' +
      '<div class="panel-heading"><h2 id="team-title" tabindex="-1">Команды на 4 игрока</h2><span class="panel-meta">Побед · ' +
      displayNumber.format(total) + '</span></div><div class="team-content">' +
      '<div class="pool-filters" role="group" aria-label="Сложность забегов">' + controls + '</div>' +
      '<p class="team-summary">Составы по числу опубликованных побед. Время Кольяччи — медиана на указанной сложности.</p>' +
      (list ? '<ol class="team-list">' + list + '</ol>' : '<p class="empty">В выборке пока нет побед на этой сложности.</p>') +
      (teams.length > visibleTeams ? '<button class="build-shortcut" type="button" data-more-teams>Показать ещё составы</button>' : '') +
      '</div></section>';
  }

  function drawPage() {
    for (const button of document.querySelectorAll('[data-page]')) {
      button.setAttribute('aria-pressed', String(button.dataset.page === page));
    }
    if (page === 'teams') drawTeamPage();
    else drawHero();
  }

  function drawSouvenirs() {
    const list = $('#souvenir-list');
    for (const button of detail.querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === souvenirView));
    }
    if (souvenirView === 'augments') {
      list.innerHTML = hero.abilities.map((ability) => '<details class="ability">' +
        '<summary><img src="' + asset(ability.id) + '" alt="" width="36" height="36">' +
        '<span>' + escape(ability.name) + '</span><small>' + ability.augments.length + '</small></summary>' +
        (ability.augments.length ? effects(ability.augments) :
          '<p class="mini-copy">Для способности нет отдельных примочек.</p>') + '</details>').join('');
      return;
    }

    const byPool = {
      all: souvenirs,
      main: souvenirs.filter((entry) => entry.pool === 'main'),
      flex: souvenirs.filter((entry) => entry.pool === 'flex'),
      runs: souvenirs.filter((entry) => entry.runCount > 0),
    };
    const filtered = byPool[souvenirPool];
    const initial = filtered.slice(0, 12);
    const visible = moreSouvenirs ? filtered : filtered.filter((entry) => initial.includes(entry) || entry === picked);
    const filters = Object.entries({ all: 'Все', ...pools, runs: 'Есть победы 4+' }).map(([id, title]) => {
      const count = byPool[id].length;
      return '<button type="button" data-pool="' + id + '" aria-pressed="' + (souvenirPool === id) + '">' +
        title + ' <span>' + count + '</span></button>';
    }).join('');
    list.innerHTML = '<div class="pool-filters" aria-label="Пул сувениров">' + filters + '</div>' + tiers.map((tier) => {
      const rows = visible.filter((entry) => entry.tier === tier);
      if (!rows.length) return '';
      return '<div class="souvenir-group"><p class="category-label"><span aria-hidden="true"></span>' +
        guide.tierNames[tier] + '</p><div class="souvenir-grid">' + rows.map((entry) =>
          '<button class="souvenir-choice" type="button" data-souvenir="' + entry.id +
          '" aria-pressed="' + (picked === entry) + '"' +
          '><img src="' + asset(entry.id) +
          '" alt="" width="46" height="43"><span class="souvenir-copy"><strong>' + escape(entry.name) + '</strong><small>' +
          pools[entry.pool] + (entry.ability ? ' · ' + escape(entry.ability.name) : '') +
          (entry.runCount ? ' · 4+ (' + entry.runCount + ')' : '') +
          '</small></span>' + tierBadge(entry.tier) + '</button>').join('') +
        '</div></div>';
    }).join('') + (!visible.length ? '<p class="empty">В этом пуле нет сувениров.</p>' : '') + (filtered.length > 12 ?
      '<button class="text-button list-toggle" type="button" data-more-souvenirs aria-expanded="' + moreSouvenirs + '">' +
      (moreSouvenirs ? 'Свернуть список' : 'Показать все (' + filtered.length + ')') +
      ' <span aria-hidden="true">' + (moreSouvenirs ? '↑' : '↓') + '</span></button>' : '') +
      '<button type="button" class="build-shortcut" data-jump="build">К сборке <span aria-hidden="true">↓</span></button>';
  }

  function shopGroups() {
    return [
      { key: 'items', name: 'Предметы героя', ids: hero.items },
      { key: 'relics', name: 'Реликвии героя', ids: hero.relics },
      { key: 'components', name: 'Компоненты рецептов', ids: hero.components },
      { key: 'limited', name: 'Спецпредложения', ids: [...GAME.shop.limited, ...GAME.shop.tools, 'item_aghanims_shard'] },
      { key: 'upgrades', name: 'Улучшения через спецпредложения', ids: Object.values(hero.limited) },
    ];
  }

  function itemGrid(ids, ratings) {
    return '<div class="item-grid">' + ids.map((id) => {
      const item = GAME.items[id];
      const rating = ratings?.get(id);
      return '<button class="item-card" type="button" data-item="' + item.id + '" title="' + escape(item.name) +
        '"><span class="item-art"><img src="' + asset(item.id) + '" alt="" width="88" height="64" loading="lazy">' +
        (item.category === 'relic' ? '<span aria-hidden="true" class="relic-mark">◆</span>' : '') +
        (rating?.tier ? '<span class="item-rank">' + tierBadge(rating.tier) + '</span>' : '') +
        '</span><span class="item-name">' + escape(item.name) + '</span>' +
        (rating?.tier ? '<span class="item-change">' + signedNumber.format(rating.change) + '%</span>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function drawItemTiers(list) {
    const { results, total } = guide.getItemTiers(damageMetric, damageScope === 'hero' ? hero.id : undefined);
    const available = [...new Set(shopGroups().flatMap(({ ids }) => ids))].filter((id) => GAME.items[id]);
    const rated = available.filter((id) => results.get(id).tier)
      .sort((a, b) => results.get(b).change - results.get(a).change || results.get(b).withItem - results.get(a).withItem);
    const controls = (entries, key, active) => entries.map(([id, title]) =>
      '<button type="button" data-' + key + '="' + id + '" aria-pressed="' + (id === active) + '">' +
      escape(title) + '</button>').join('');
    const groups = tiers.map((tier) => {
      const ids = rated.filter((id) => results.get(id).tier === tier);
      return ids.length ? '<section class="shop-group" data-item-tier="' + tier + '">' +
        '<h3 class="category-label">Тир ' + tier + ' · ' + ids.length + '</h3>' + itemGrid(ids, results) + '</section>' : '';
    }).join('');
    const unrated = available.filter((id) => !results.get(id).tier);
    list.innerHTML = '<div class="pool-filters" role="group" aria-label="Показатель урона">' +
      controls(Object.entries(guide.damageMetrics), 'damage-metric', damageMetric) + '</div>' +
      '<div class="pool-filters" role="group" aria-label="Герои в выборке">' +
      controls([['all', 'Все герои'], ['hero', hero.name]], 'damage-scope', damageScope) + '</div>' +
      '<p class="damage-context">' + displayNumber.format(total) +
      ' победных отчётов на 3+. Сравнение урона героя с предметом и без него.' +
      ' <button class="text-button" type="button" data-method>Методика</button></p>' +
      (groups || '<p class="empty">Пока мало сопоставимых побед для оценки.</p>') +
      (unrated.length ? '<details class="unrated-items"><summary>Без тира · ' + unrated.length + '</summary>' +
        itemGrid(unrated) + '</details>' : '');
    $('#shop-count').textContent = rated.length + ' / ' + available.length;
  }

  function drawShop() {
    const list = $('#shop-items');
    const all = shopCategory === 'all';
    const groups = shopGroups().filter(({ key }) => all || key === shopCategory);
    const seen = new Set();
    list.classList.toggle('shop-all', all || shopCategory === 'ranks');
    for (const button of detail.querySelectorAll('[data-category]')) {
      button.setAttribute('aria-pressed', String(button.dataset.category === shopCategory));
    }
    if (shopCategory === 'ranks') {
      drawItemTiers(list);
      return;
    }
    list.innerHTML = groups.map(({ key, name, ids }) => {
      const unique = [...new Set(ids)].filter((id) => GAME.items[id] && !seen.has(id));
      if (!unique.length) return '';
      unique.forEach((id) => seen.add(id));
      return '<section class="shop-group" data-shop-group="' + key + '">' +
        (all ? '<h3 class="category-label">' + name + ' · ' + unique.length + '</h3>' : '') +
        itemGrid(unique) + '</section>';
    }).join('') || '<p class="empty">Список пуст.</p>';
    $('#shop-count').textContent = seen.size;
  }

  function drawBuild() {
    const { builds, total } = guide.getBuilds(hero, picked);
    const variants = builds.map(({ gear, difficulty, url }, index) => '<div class="build-variant"><h3>' +
      '<a href="' + escape(url) + '" target="_blank" rel="noopener" aria-label="Отчёт ' + (index + 1) +
      ' о победе на сложности ' + difficulty + '">Забег · ' + difficulty + '<span aria-hidden="true"> ↗</span></a></h3>' +
      '<div class="inventory" role="group" aria-label="Предметы из забега ' + (index + 1) + '">' + gear.map((id) => GAME.items[id]).map((item) =>
        '<button type="button" class="inventory-slot" data-item="' + item.id +
        '" aria-label="' + escape(item.name) + '" aria-haspopup="dialog">' +
        '<img src="' + asset(item.id) + '" alt="" width="88" height="64"></button>').join('') + '</div></div>').join('');
    const runNotes = builds.map(({ souvenirs: taken, partialSouvenirs, omittedItems }, index) => {
      const others = taken.filter((id) => id !== picked.id).map((id) => GAME.souvenirs[id].name);
      const notes = [];
      if (others.length) notes.push('другие сувениры — ' + others.join(', '));
      if (partialSouvenirs) notes.push('подтверждены только сувениры из урона или примочек отчёта');
      if (omittedItems) notes.push('показаны предметы лавки из каталога');
      return notes.length ? '<li>Забег ' + (index + 1) + ' · ' + escape(notes.join('. ')) + '</li>' : '';
    }).join('');
    const method = '<details class="build-method"><summary>О выборке</summary>' +
      '<p>Каждая строка — инвентарь из отдельной победы ' + escape(hero.name) + ' с сувениром ' + escape(picked.name) +
      '. Выше стоят забеги с одним сувениром и чаще встречающимися предметами.</p>' +
      (runNotes ? '<ul>' + runNotes + '</ul>' : '') + '</details>';
    $('#build').innerHTML = '<div class="panel-heading"><h2 id="build-title" tabindex="-1">Ситуативная сборка</h2>' +
      '<span class="panel-meta">Побед на 4+ · ' + displayNumber.format(total) + '</span></div><div class="build-content">' +
      '<section class="souvenir-detail" aria-labelledby="inspected-title">' +
      '<div class="build-intro"><img src="' + asset(picked.id) + '" alt="" width="60" height="56"><div>' +
      '<h3 id="inspected-title">' + escape(picked.name) + '</h3><div class="build-meta">' + tierBadge(picked.tier) +
      ' ' + pools[picked.pool] + ' ' + coin(picked.cost) + '</div></div></div>' +
      (picked.translation ? '<p class="game-description">' + escape(picked.translation) + '</p>' : '') +
      (picked.augments.length ? '<details class="inline-augments" open><summary>Примочки</summary>' +
        effects(picked.augments) + '</details>' : '') +
      '</section>' + (total ? '<div class="build-variants">' + variants + '</div>' + method :
        '<p class="empty">В выборке пока нет побед этого героя на сложности 4+ с этим сувениром.</p>') + '</div>';
  }

  const effectNames = {
    AbilityCooldown: 'Перезарядка', AbilityManaCost: 'Расход маны', impact_damage: 'Начальный урон',
    damage_per_second: 'Урон в секунду', flat_damage_per_second: 'Урон в секунду',
    ward_duration: 'Длительность тотема', courage_chance_pct: 'Шанс контратаки',
    turret_count: 'Число турелей', turret_duration: 'Время жизни турелей',
    missile_damage: 'Урон ракеты', missile_spawn_interval: 'Интервал между выстрелами',
    odds_factor_pct: 'Бонусы Overwhelming Odds', gold_per_round: 'Золото за раунд',
    slow_pct: 'Замедление за заряд', int_damage_pct: 'Урон от интеллекта',
    bond_duration: 'Длительность связи', damage_share_pct: 'Доля передаваемого урона',
    barrier_duration: 'Длительность барьера', barrier_pct: 'Доля урона в барьер',
    magic_resist_reduction: 'Снижение сопротивления магии', charges_per_cast: 'Число атак',
    stun_duration: 'Длительность оглушения', cleave_damage: 'Прорубающий урон',
    spread_count: 'Число целей распространения',
    plague_damage_pct: 'Урон чумы', health_loss_pct: 'Порог потери здоровья',
    ability_level: 'Уровень способности', bonus_ability_level: 'Уровень способности', additional_levels: 'Уровень способности',
    ward_damage: 'Урон тотема', duration: 'Длительность', health_pct: 'Здоровье', damage_pct: 'Урон',
    torrent_storm_duration: 'Длительность серии Torrent', torrent_power_pct: 'Урон Torrent',
    boat_factor_pct: 'Размер, урон и эффект рома', whirling_death_pct: 'Эффективность Whirling Death',
    stacks_applied: 'Заряды Fury Swipes', bonus_radius: 'Бонус к радиусу', buff_duration: 'Длительность усиления',
    bonus_charges: 'Дополнительные заряды', active_duration: 'Длительность действия',
    proc_chance_pct: 'Шанс срабатывания', attack_speed: 'Скорость атаки', armor_per_stack: 'Броня за заряд',
    bonus_attack_range: 'Бонус к дальности атаки', bonus_duration: 'Дополнительная длительность',
    spell_amp_per_captain: 'Усиление заклинаний за капитана', free_rerolls: 'Бесплатные обновления лавки',
    explosion_radius: 'Радиус взрыва', explosion_damage: 'Урон взрыва', cast_range: 'Дальность применения',
  };

  function effectValue(effect, level) {
    const number = Number.parseFloat(level);
    if (!number) return '—';
    const reduction = ['AbilityCooldown', 'AbilityManaCost', 'missile_spawn_interval'].includes(effect.key);
    const sign = reduction || number < 0 ? '−' : '+';
    const unit = reduction || effect.key.endsWith('_pct') || level.endsWith('%') ? '%' : '';
    return sign + displayNumber.format(Math.abs(number)) + unit;
  }

  function effects(augments) {
    return '<ul class="effects">' + augments.map((entry) => '<li>' + entry.effects.map((effect) =>
      '<div class="effect"><span>' + escape(effectNames[effect.key] || effect.label) + '</span><span>' +
      effect.levels.map((level, index) => '<b class="rarity rarity-' + (index + 1) + '" title="' +
        ['Обычная', 'Необычная', 'Редкая', 'Легендарная'][index] + '">' +
        escape(effectValue(effect, level)) + '</b>').join('') + '</span></div>').join('') +
      '</li>').join('') + '</ul>';
  }

  function inspectItem(id) {
    const item = GAME.items[id];
    if (!item) return;
    const groups = shopGroups();
    const usedIn = [...new Set(groups.flatMap(({ ids }) => ids))].map((itemId) => GAME.items[itemId])
      .filter((entry) => entry?.recipes?.some((recipe) => recipe.parts.includes(id)));
    const sources = groups.filter(({ ids }) => ids.includes(id)).map(({ name }) => name).join(' · ');
    const description = window.MIDWAY_ITEM_RU[id.slice(5)];
    const { total, itemCounts } = guide.getBuilds(hero, picked);
    const frequency = itemCounts[id];
    const rating = guide.getItemTiers(damageMetric, damageScope === 'hero' ? hero.id : undefined).results.get(id);
    const ratingText = rating.tier ? '<p class="item-damage-rating">' + tierBadge(rating.tier) + ' ' +
      escape(guide.damageMetrics[damageMetric]) + ' · ' + signedNumber.format(rating.change) + '% на 3+' +
      ' · ' + (damageScope === 'hero' ? escape(hero.name) : 'все герои') + '</p>' +
      '<p class="item-sources">С предметом · ' + rating.withItem + ' / без предмета · ' + rating.withoutItem +
      ' сопоставимых побед.</p>' : (shopCategory === 'ranks' ?
        '<p class="item-sources">Для тира пока мало сопоставимых побед на 3+.</p>' : '');
    const recipes = (item.recipes || []).map((recipe) =>
      '<div class="recipe">' + recipe.parts.map((part) => {
        const component = GAME.items[part];
        return component ? '<button type="button" class="recipe-piece" data-item="' + component.id +
          '"><img src="' + asset(component.id) + '" width="42" height="30" alt="">' +
          escape(component.name) + '</button>' : '';
      }).join('') + (recipe.gold ? '<span>Рецепт ' + coin(recipe.gold) + '</span>' : '') + '</div>').join('');
    showDialog('<div class="dialog-item"><img src="' + asset(id) + '" width="80" height="58" alt=""><div><h2 id="dialog-title">' +
      escape(item.name) + '</h2><p>' + (item.category === 'relic' ? 'Реликвия' : 'Предмет') +
      ' ' + coin(item.cost) + '</p></div></div>' +
      (description ? '<p class="game-description">' + escape(description) + '</p>' : '') +
      ratingText +
      (frequency ? '<p class="item-sources">С ' + escape(picked.name) + ' встречался в ' +
        displayNumber.format(frequency) + ' из ' + displayNumber.format(total) + ' побед на 4+.</p>' : '') +
      (recipes ? '<h3>Рецепт</h3>' + recipes : '') +
      (usedIn.length ? '<h3>Собирается в</h3><div class="recipe">' + usedIn.map((target) =>
        '<button type="button" class="recipe-piece" data-item="' + target.id + '">' + escape(target.name) +
        '</button>').join('') + '</div>' : '') +
      (sources ? '<p class="item-sources">' + escape(sources) + '</p>' : ''));
  }

  function showMethod() {
    const rules = guide.itemTierRules;
    showDialog('<h2 id="dialog-title">Данные и методика</h2>' +
      '<h3>Рейтинг героев</h3><p>Все сложности вместе. Винрейт и скорректированное отклонение от среднего взяты из ' +
      'DotaCounterPick. Снимок от ' + escape(GAME.source.rankingAt) + ' UTC. ' +
      'Тиры по скорректированному результату: S от +6 п. п., A от +2,5, B от 0, C ниже 0.</p>' +
      '<p><a href="' + GAME.source.ranking + '" target="_blank" rel="noopener">Статистика забегов ↗</a></p>' +
      '<h3>Сувениры</h3><p>Main pool и Flex pool взяты из игровых полей m_Souvenirs и m_FlexSouvenirPool. ' +
      'Тиры S–C — оценки по эффекту, роли героя и совместимости с его способностями.</p>' +
      '<h3>Сборки</h3><p>Публичная выборка Midway of Madness от ' + escape(RUNS.asOf) + ' охватывает ' +
      RUNS.heroCount + ' героя. Для каждого сувенира учитываются победы на сложности 4+, где его взял выбранный герой. ' +
      'Приоритет у отчётов с одним сувениром, затем учитывается частота предметов в совпавших забегах. ' +
      'Указана частота использования в опубликованных победах. Для расчёта влияния на шанс победы нужна также выборка поражений.</p>' +
      '<p><a href="' + escape(RUNS.source) + '" target="_blank" rel="noopener">Библиотека отчётов ↗</a></p>' +
      '<h3>Тиры предметов</h3><p>Использовано ' + RUNS.itemMatchCount + ' победных отчётов на сложности 3+. ' +
      'Сравниваем медианный урон героя с предметом и без него на одинаковой сложности. Отношения медиан объединяем ' +
      'геометрическим средним, где вес равен числу побед в меньшей группе. Можно выбрать суммарный урон по боссам ' +
      'или весь урон в минуту забега.</p>' +
      '<p>Тир рассчитывается при наличии от ' + rules.minWith + ' побед с предметом, от ' + rules.minWithout +
      ' без него и хотя бы ' + rules.minComparable + ' сопоставимых пар. ' +
      'Пороги S, A и B составляют ' + signedNumber.format(rules.S) + '%, ' + signedNumber.format(rules.A) + '% и ' +
      signedNumber.format(rules.B) + '% соответственно. Меньшее значение даёт C. ' +
      'Разница включает вклад остальных предметов, сувениров, игрока и команды.</p>' +
      '<h3>Команды</h3><p>Составы из четырёх разных героев учитываются по одному разу за матч. Сортировка по числу ' +
      'побед на выбранной сложности и максимальной пройденной сложности. Время Кольяччи — медиана подтверждённых ' +
      'отчётов на самой частой сложности для этого состава. Частота относится к опубликованным победам.</p>' +
      '<h3>Лавка</h3><p>Сборка ' + GAME.source.build + '. Обычные предметы и реликвии взяты из m_Items и m_Antiques героя. ' +
      'Вкладка «Все предметы» включает их компоненты, общий слот спецпредложения и доступные герою улучшения через этот слот. ' +
      'Для сборки Trident нужен его рецепт в пуле героя.</p>' +
      '<p><a href="https://github.com/SteamTracking/GameTracking-Dota2/commit/' + GAME.source.revision +
      '" target="_blank" rel="noopener">Снимок файлов игры ↗</a></p><p><a href="https://www.dota2.com/cosmicchaos" ' +
      'target="_blank" rel="noopener">Официальная страница режима ↗</a></p>');
  }

  function showDialog(html) {
    dialogContent.innerHTML = html;
    if (!dialog.open) dialog.showModal();
  }

  function scrollTo(id) {
    document.getElementById(id)?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    });
  }

  async function changeHero(id) {
    const target = GAME.heroes.find((entry) => entry.id === id);
    if (!target) return;
    const current = ++revision;
    const mobile = matchMedia('(max-width: 760px)').matches;
    const fromTeams = page === 'teams';
    if (target === hero) {
      fade?.cancel();
      if (fromTeams) {
        page = 'heroes';
        drawPage();
        setRoute();
      }
      if (mobile) scrollTo('hero-detail');
      return;
    }
    const hadFocus = document.activeElement?.dataset.hero === id;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    fade?.cancel();
    if (!reduced) {
      fade = detail.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' });
      await fade.finished.catch(() => {});
    }
    if (current !== revision) return;
    hero = target;
    souvenirs = guide.getSouvenirs(hero);
    picked = defaultSouvenir();
    souvenirView = 'souvenirs';
    souvenirPool = 'all';
    moreSouvenirs = false;
    shopCategory = 'items';
    page = 'heroes';
    drawRoster();
    if (hadFocus) catalogue.querySelector('[data-hero="' + id + '"]')?.focus({ preventScroll: true });
    drawPage();
    setRoute();
    fade?.cancel();
    if (!reduced) fade = detail.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 190 });
    if (mobile) scrollTo('hero-detail');
  }

  function changeSouvenir(id) {
    const entry = souvenirs.find((item) => item.id === id);
    if (!entry) return;
    picked = entry;
    drawSouvenirs();
    drawBuild();
    setRoute();
    $('#souvenir-list [data-souvenir="' + id + '"]')?.focus({ preventScroll: true });
  }

  $('#hero-search').addEventListener('input', (event) => {
    heroQuery = event.target.value;
    drawRoster();
  });
  document.addEventListener('click', (event) => {
    const control = event.target.closest('button[data-hero],button[data-view],button[data-category],button[data-souvenir],' +
      'button[data-item],button[data-pool],[data-method],[data-close],[data-page],[data-team-difficulty],' +
      '[data-damage-metric],[data-damage-scope],[data-more-teams],[data-more-souvenirs],[data-jump]');
    if (!control) {
      if (event.target === dialog) dialog.close();
      return;
    }
    const data = control.dataset;
    if (data.hero) changeHero(data.hero);
    else if (data.page && data.page !== page) {
      revision++;
      fade?.cancel();
      page = data.page;
      drawPage();
      setRoute();
      if (matchMedia('(max-width: 760px)').matches) scrollTo('hero-detail');
    } else if (data.teamDifficulty) {
      teamDifficulty = data.teamDifficulty;
      visibleTeams = 12;
      drawTeamPage();
      setRoute();
      detail.querySelector('[data-team-difficulty="' + teamDifficulty + '"]').focus({ preventScroll: true });
    } else if (data.moreTeams != null) {
      const previous = visibleTeams;
      visibleTeams += 12;
      drawTeamPage();
      detail.querySelectorAll('.team-card .team-hero')[previous * 4]?.focus({ preventScroll: true });
    } else if (data.view) {
      souvenirView = data.view;
      drawSouvenirs();
    } else if (data.pool) {
      souvenirPool = data.pool;
      moreSouvenirs = false;
      drawSouvenirs();
      detail.querySelector('[data-pool="' + data.pool + '"]').focus({ preventScroll: true });
    } else if (data.category) {
      shopCategory = data.category;
      drawShop();
    } else if (data.damageMetric || data.damageScope) {
      if (data.damageMetric) damageMetric = data.damageMetric;
      else damageScope = data.damageScope;
      drawShop();
      const field = data.damageMetric ? 'damage-metric' : 'damage-scope';
      detail.querySelector('[data-' + field + '="' + (data.damageMetric || data.damageScope) + '"]')
        .focus({ preventScroll: true });
    } else if (data.item) inspectItem(data.item);
    else if (data.souvenir) changeSouvenir(data.souvenir);
    else if (data.method != null) showMethod();
    else if (data.close != null) dialog.close();
    else if (data.moreSouvenirs != null) {
      moreSouvenirs = !moreSouvenirs;
      drawSouvenirs();
      detail.querySelector('[data-more-souvenirs]')?.focus({ preventScroll: true });
    } else if (data.jump) {
      event.preventDefault();
      $('#build-title').focus({ preventScroll: true });
      scrollTo(data.jump);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !dialog.open && !/INPUT|TEXTAREA/.test(event.target.tagName) && !event.target.isContentEditable) {
      event.preventDefault();
      $('#hero-search').focus();
    }
  });

  drawRoster();
  drawPage();
  if (location.hash) setRoute();
})();
