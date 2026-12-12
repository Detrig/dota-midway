(() => {
  const ID = 'item_dark_carnival_relic_';
  const GAME = window.MIDWAY;
  const roles = {
    magic: 'Урон способностями', attack: 'Атаки', summon: 'Призывы', support: 'Помощь команде',
    tank: 'Выживаемость', control: 'Контроль', mobility: 'Мобильность', economy: 'Экономика',
  };
  const heroRoles = {
    arc_warden: ['attack','magic','summon'], axe: ['tank','control','magic'],
    bex: ['magic','summon','support'], crystal_maiden: ['magic','control','support'],
    dark_seer: ['magic','control','tank'], dawnbreaker: ['tank','attack','support'],
    dazzle: ['support','magic','attack'], gyrocopter: ['attack','magic','summon'],
    hoodwink: ['magic','attack','control'], invoker: ['magic','control','summon'],
    keeper_of_the_light: ['support','magic','control'], kez: ['attack','mobility','tank'],
    kunkka: ['control','magic','attack'], largo: ['support','magic','summon'],
    legion_commander: ['tank','attack','support'], lina: ['magic','attack','control'],
    marci: ['attack','tank','mobility'], mars: ['tank','control','attack'],
    mirana: ['attack','magic','control'], muerta: ['attack','magic','control'],
    oracle: ['support','magic','control'], shredder: ['magic','tank','mobility'],
    snapfire: ['magic','attack','control'], sniper: ['attack','magic','control'],
    spirit_breaker: ['tank','control','mobility'], techies: ['magic','control','attack'],
    troll_warlord: ['attack','tank','mobility'], ursa: ['attack','tank','mobility'],
    venomancer: ['magic','summon','support'], void_spirit: ['magic','mobility','attack'],
    windrunner: ['attack','magic','mobility'],
  };

  const named = {
    spiteblood_gland: ['magic', 'tank', 'venomancer_noxious_plague', 'S'],
    miasma_fang: ['magic', 'control', 'venomancer_venomous_gale', 'A'],
    nesting_urn: ['summon', 'control', 'venomancer_plague_ward', 'A'],
    serpent_locket: ['support', 'magic', 'venomancer_snakekiss', 'B'],
    engorgers_orb: ['magic', 'tank', 'bex_howling_mass', 'S'],
    fertile_wraps: ['summon', 'magic', 'bex_eldritch_grasp', 'A'],
    bloated_bilesac: ['summon', 'magic', 'bex_cosmic_horrors', 'A'],
    curse_whistle: ['support', 'magic', 'bex_shriek_of_shuggoth', 'B'],
    captains_wheel: ['control', 'magic', 'kunkka_ghostship', 'S'],
    tiny_boat: ['magic', 'support', 'kunkka_torrent', 'S'],
    claddish_cutlass: ['attack', 'mobility', 'kunkka_tidebringer', 'S'],
    sea_legs: ['mobility', 'control', 'kunkka_x_marks_the_spot_dc', 'A'],
    whirlwind_rig: ['mobility', 'magic', 'shredder_timber_chain_dc', 'S'],
    barbed_plate: ['tank', 'magic', 'shredder_reactive_armor_dc', 'A'],
    lifeline_chain: ['support', 'mobility', 'shredder_timber_chain_dc', 'A'],
    warped_saw: ['magic', 'control', 'shredder_chakram', 'A'],
    shopkeepers_favor: ['economy', 'economy', null, 'A'],
    goblins_greed: ['economy', 'economy', null, 'A'],
    unicycle: ['mobility', 'magic', null, 'B'],
    supernova: ['support', 'tank', null, 'B'],
  };

  const tierNames = { S: 'Приоритет', A: 'Хороший выбор', B: 'Ситуативно', C: 'Низкий приоритет' };
  const tierOrder = ['S','A','B','C'];

  function classify(text) {
    return Object.entries({
      magic: /magic(?:al)? damage|spell (?:amplification|damage)|damage per (?:second|tick)|mana cost|cast range|cooldown/,
      attack: /attack(?:s|ing)?|critical|cleave|projectiles?|attack speed|on hit/,
      summon: /summon|plague ward|cosmic horror|treant|spawn(?:s|ed)?|illusion|turret/,
      support: /heal(?:s|ing)?|all(?:y|ies|ied)|strong dispel|resurrect|reviv/,
      tank: /damage reduction|max(?:imum)? health|barrier|armor|resistan|invulnerab|heal(?:s|ing)?/,
      control: /stun|slow(?:s|ed)?|root|silence|fear|taunt|disarm|knockback|hex/,
      mobility: /movement speed|teleport|blink|free path|move through/,
      economy: /gold|shop|reroll|re-roll|discount/,
    }).filter(([, pattern]) => pattern.test(text)).map(([role]) => role);
  }

  function abilityRole(ability, defaults) {
    if (!ability) return undefined;
    const clue = ability.id + ' ' + ability.name.toLowerCase();
    if (/ward|horror|golem|turret|eidolon|forged_spirit|tempest_double|familiars|froglings/.test(clue)) return 'summon';
    if (/heal|promise|snakekiss|shadow_wave|gladiators_unite|arcane_aura|overcharge|press_the_attack/.test(clue)) return 'support';
    if (/flak|take_aim|falcon_rush|fury_swipes|focus.?fire|sleight|gunslinger|unleash|attack|lil_shredder|pierce_the_veil|tidebringer|rebound|luminosity|rage_band|starbreaker|greater_bash|moment_of_courage/.test(clue)) return 'attack';
    if (/berserkers_call|reactive_armor|bulldoze|enrage|battle_trance|dispersion/.test(clue)) return 'tank';
    if (/charge_of_darkness|astral_step|timber_chain|shukuchi|grappling_claw/.test(clue)) return 'mobility';
    const signals = classify((ability.description || '').toLowerCase());
    return defaults.find((role) => signals.includes(role)) || signals[0] || defaults[0];
  }

  function mentionedAbility(hero, text) {
    const mechanic = text.replace(/^[^.]+can be learned at level 1[^.]*\.\s*/i, '');
    return hero.abilities.map((ability) => {
      const name = ability.name.toLowerCase();
      const position = name.length > 3 ? mechanic.indexOf(name) : -1;
      return { ability, position };
    }).filter(({ position }) => position >= 0)
      .sort((a, b) => a.position - b.position || b.ability.name.length - a.ability.name.length)[0]?.ability;
  }

  function assess(hero, id) {
    const souvenir = GAME.souvenirs[id];
    const short = id.replace(ID, '');
    const defaults = heroRoles[hero.id];
    const text = (souvenir.description || '').toLowerCase();
    const configuration = named[short];
    const ability = hero.abilities.find((entry) => entry.id === configuration?.[2]) || mentionedAbility(hero, text);
    const main = hero.main.includes(id);
    const signals = classify(text);
    const role = configuration?.[0] || abilityRole(ability, defaults) ||
      defaults.find((entry) => signals.includes(entry)) || signals[0] || defaults[0];
    const fits = defaults.includes(role);
    const tier = configuration?.[3] || (ability
      ? (role === defaults[0] && main ? 'S' : 'A')
      : (main && fits ? 'A' : fits || role === 'economy' || role === 'mobility' ? 'B' : 'C'));
    return { ...souvenir, ability, role, secondary: configuration?.[1] || defaults.find((entry) => entry !== role), tier,
      pool: main ? 'main' : 'flex',
      translation: window.MIDWAY_SOUVENIR_RU[short] };
  }

  function getSouvenirs(hero) {
    const reportCounts = {};
    for (const { difficulty, souvenirs } of window.MIDWAY_RUNS.heroes[hero.id] || []) {
      if (difficulty < 4) continue;
      for (const id of souvenirs) reportCounts[id] = (reportCounts[id] || 0) + 1;
    }
    return [...new Set([...hero.main, ...hero.flex])].map((id) => ({ ...assess(hero, id), runCount: reportCounts[id] || 0 }))
      .sort((a, b) => tierOrder.indexOf(a.tier) - tierOrder.indexOf(b.tier) ||
        Number(Boolean(b.ability)) - Number(Boolean(a.ability)) || a.name.localeCompare(b.name));
  }

  function getBuilds(hero, souvenir) {
    const matches = (window.MIDWAY_RUNS.heroes[hero.id] || [])
      .filter(({ difficulty, souvenirs }) => difficulty >= 4 && souvenirs.includes(souvenir.id));
    const itemCounts = {};
    for (const match of matches) {
      for (const id of new Set(match.gear)) itemCounts[id] = (itemCounts[id] || 0) + 1;
    }

    const score = ({ gear }) => gear.reduce((sum, id) => sum + itemCounts[id], 0) / gear.length;
    const solo = (run) => !run.partialSouvenirs && run.souvenirs.length === 1;
    const ranked = [...matches].sort((a, b) => Number(solo(b)) - Number(solo(a)) ||
      score(b) - score(a) || b.gear.length - a.gear.length || b.difficulty - a.difficulty);
    const signatures = new Set();
    const builds = [];
    for (const entry of ranked) {
      const signature = [...entry.gear].sort().join(' ');
      if (signatures.has(signature)) continue;
      signatures.add(signature);
      builds.push(entry);
      if (builds.length === 3) break;
    }
    return { builds, total: matches.length, itemCounts };
  }

  const damageMetrics = { boss: 'Урон по боссам', perMinute: 'Общий урон в минуту' };
  const itemTierRules = { minWith: 8, minWithout: 8, minComparable: 6, S: 20, A: 8, B: -8 };
  const cachedTiers = new Map();

  function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function damageRank(item, groups) {
    let withItem = 0;
    let withoutItem = 0;
    let comparable = 0;
    let weightedChange = 0;
    for (const runs of groups) {
      const equipped = [];
      const others = [];
      for (const run of runs) {
        (run.equipment.has(item) ? equipped : others).push(run.damage);
      }
      if (!equipped.length || others.length < 2) continue;
      const withMedian = median(equipped);
      const withoutMedian = median(others);
      if (!withMedian || !withoutMedian) continue;
      const weight = Math.min(equipped.length, others.length);
      comparable += weight;
      withItem += equipped.length;
      withoutItem += others.length;
      weightedChange += weight * Math.log(withMedian / withoutMedian);
    }

    if (withItem < itemTierRules.minWith || withoutItem < itemTierRules.minWithout ||
        comparable < itemTierRules.minComparable) return { withItem, withoutItem };

    const change = Math.round(Math.expm1(weightedChange / comparable) * 1000) / 10;
    const tier = ['S', 'A', 'B'].find((name) => change >= itemTierRules[name]) || 'C';
    return { tier, change, withItem, withoutItem };
  }

  function getItemTiers(metric, heroId) {
    const key = metric + '/' + (heroId || '');
    if (cachedTiers.has(key)) return cachedTiers.get(key);
    const groups = [];
    let total = 0;
    for (const [hero, matches] of Object.entries(window.MIDWAY_RUNS.heroes)) {
      if (heroId && hero !== heroId) continue;
      const byDifficulty = new Map();
      for (const run of matches) {
        const damage = run.damage?.[metric];
        if (run.difficulty < 3 || !Number.isFinite(damage)) continue;
        const group = byDifficulty.get(run.difficulty) || [];
        group.push({ equipment: new Set(run.listedGear || run.gear), damage });
        byDifficulty.set(run.difficulty, group);
        total++;
      }
      groups.push(...[...byDifficulty.values()].filter((group) => group.length >= 3));
    }
    const results = new Map(Object.keys(GAME.items).map((id) => [id, damageRank(id, groups)]));
    const itemTiers = { results, total };
    cachedTiers.set(key, itemTiers);
    return itemTiers;
  }

  function getTeams(difficulty) {
    const matches = window.MIDWAY_RUNS.teams.filter((run) =>
      difficulty === '3+' || (difficulty === '6+' ? run.difficulty >= 6 : run.difficulty === Number(difficulty)));
    const lineups = Object.groupBy(matches, ({ lineup }) => lineup.join(' '));
    const teams = Object.values(lineups).map((runs) => {
      const byDifficulty = Object.entries(Object.groupBy(runs, (run) => run.difficulty))
        .sort(([a, first], [b, second]) => second.length - first.length || Number(b) - Number(a));
      const [commonLevel, commonRuns] = byDifficulty[0];
      const highest = Math.max(...runs.map((run) => run.difficulty));
      const timings = commonRuns.map(({ bossMs }) => bossMs).filter(Number.isFinite);
      const proof = runs.find((run) => run.difficulty === highest && run.bossMs) ||
        runs.find((run) => run.difficulty === highest);
      return {
        lineup: runs[0].lineup,
        wins: runs.length,
        highest,
        commonLevel: Number(commonLevel),
        bossMs: timings.length ? median(timings) : undefined,
        bossReports: timings.length,
        url: proof.url,
      };
    }).sort((a, b) => b.wins - a.wins || b.highest - a.highest ||
      b.commonLevel - a.commonLevel || (a.bossMs ?? Infinity) - (b.bossMs ?? Infinity));
    return { teams, total: matches.length };
  }

  window.MIDWAY_GUIDE = {
    roles, tierNames, tierOrder, getSouvenirs, getBuilds,
    damageMetrics, itemTierRules, getItemTiers, getTeams,
  };
})();
