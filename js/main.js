/* ICA website. Plain JavaScript, no framework.
   All content comes from the files in the "data" folder,
   which are edited in Pages CMS. You never need to change this file. */
(function () {
  'use strict';

  /* ---------- Small helpers ---------- */

  const $ = (id) => document.getElementById(id);
  const page = document.body.dataset.page;

  // Content is always treated as text, never as HTML.
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
  const webLink = (value) => /^https?:\/\//i.test(value || '') ? value : '';
  // "/images/logo.png" becomes "images/logo.png", so it works on any address.
  const imagePath = (value) => webLink(value) || String(value || '').replace(/^\/+/, '');
  const isScore = (value) => value !== null && value !== undefined && value !== '' && !isNaN(value);

  // Dark or white text, whichever contrasts more with the background.
  function textOn(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#11142B' : '#FFFFFF';
  }

  async function load(name) {
    const response = await fetch('data/' + name + '.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(name + '.json: ' + response.status);
    return response.json();
  }

  /* ---------- Dates ---------- */

  // Turns the local time at the venue into an exact moment.
  function toMoment(local, zone) {
    const wall = Date.parse(String(local).slice(0, 16) + ':00Z');
    const offset = (time) => {
      const p = {};
      new Intl.DateTimeFormat('en-US', {
        timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric',
        day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
      }).formatToParts(new Date(time)).forEach((x) => { p[x.type] = +x.value; });
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - time;
    };
    const first = wall - offset(wall);
    return new Date(wall - offset(first));
  }

  const format = (date, zone, options) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options }).format(date);
  const DAY = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
  const TIME = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };

  /* ---------- Club badge: the logo, or a pennant in the club colours ---------- */

  function pennant(club) {
    const main = color(club && club.primary_color, '#5B6078');
    const band = color(club && club.secondary_color, '#FFFFFF');
    const code = esc(club ? club.code : '?').slice(0, 24);
    const size = code.length > 4 ? 14 : 23;
    return '<path d="M2 2H78V64L40 98 2 64Z" fill="' + main + '"/>' +
      '<path d="M40 2H78V64L40 98Z" fill="#000" opacity=".1"/>' +
      '<path d="M2 2H78V17H2Z" fill="' + band + '"/>' +
      '<path d="M2 2H78V64L40 98 2 64Z" fill="none" stroke="#11142B" stroke-opacity=".22" stroke-width="1.5"/>' +
      '<text x="40" y="51" text-anchor="middle" font-size="' + size + '" font-weight="800" fill="' +
      textOn(main) + '">' + code + '</text>';
  }

  function badge(club) {
    if (club && club.logo) {
      return '<img class="badge" src="' + esc(imagePath(club.logo)) + '" alt="" loading="lazy">';
    }
    return '<svg class="badge" viewBox="0 0 80 100" aria-hidden="true">' + pennant(club) + '</svg>';
  }

  /* ---------- Pieces shared by several pages ---------- */

  function matchParts(m, data) {
    const side = (code) => {
      const team = data.teamByCode[code];
      return { name: team ? team.name : code || 'To be confirmed', club: team && data.clubByCode[team.club] };
    };
    const place = [m.venue, m.city].filter(Boolean).join(', ');
    let time = 'Time to be confirmed';
    let yours = '';
    if (!m.time_tbc) {
      time = format(m.moment, m.zone, TIME) + ' local time';
      const same = format(m.moment, m.zone, { ...DAY, ...TIME }) === format(m.moment, undefined, { ...DAY, ...TIME });
      if (!same) {
        const sameDay = format(m.moment, m.zone, DAY) === format(m.moment, undefined, DAY);
        yours = 'Your time: ' + format(m.moment, undefined, sameDay ? TIME : { weekday: 'short', day: 'numeric', month: 'short', ...TIME });
      }
    }
    let middle = '<span class="versus">v</span>';
    if (m.status === 'postponed') middle = '<span class="tag">Postponed</span>';
    else if (m.status === 'cancelled') middle = '<span class="tag">Cancelled</span>';
    else if (m.played) {
      middle = '<span class="score"><span>' + esc(m.home_score) + '</span><span aria-hidden="true">–</span><span>' + esc(m.away_score) + '</span></span>';
    } else if (m.past) middle = '<span class="tag">Result pending</span>';
    return { home: side(m.home_team), away: side(m.away_team), date: format(m.moment, m.zone, DAY), place, time, yours, middle };
  }

  function matchRow(m, data) {
    const p = matchParts(m, data);
    const when = m.played ? '' : '<span>' + esc(p.time) + '</span>' + (p.yours ? '<span>' + esc(p.yours) + '</span>' : '');
    return '<li class="match">' +
      '<div class="when"><strong>' + esc(p.date) + '</strong>' + when + '</div>' +
      '<div class="sides">' +
        '<span class="side home"><span>' + esc(p.home.name) + '</span>' + badge(p.home.club) + '</span>' +
        '<span class="middle">' + p.middle + '</span>' +
        '<span class="side away">' + badge(p.away.club) + '<span>' + esc(p.away.name) + '</span></span>' +
      '</div>' +
      '<div class="where"><strong>' + esc(m.round) + '</strong><span>' + esc(p.place) + '</span>' +
        (m.note ? '<span>' + esc(m.note) + '</span>' : '') + '</div></li>';
  }

  function nextMatch(m, data) {
    const p = matchParts(m, data);
    return '<article class="next">' +
      '<div class="next-side">' + badge(p.home.club) + '<h3>' + esc(p.home.name) + '</h3></div>' +
      '<div class="next-info">' + (m.round ? '<p>' + esc(m.round) + '</p>' : '') +
        '<p class="next-date">' + esc(p.date) + '</p>' +
        '<p>' + esc(p.time) + (p.yours ? '<br>' + esc(p.yours) : '') + '</p>' +
        '<p>' + esc(p.place) + '</p></div>' +
      '<div class="next-side">' + badge(p.away.club) + '<h3>' + esc(p.away.name) + '</h3></div></article>';
  }

  const list = (items, render, empty) =>
    items.length ? items.map(render).join('') : '<li class="empty">' + empty + '</li>';

  // Groups clubs by league, in the order the leagues first appear in the data.
  function byLeague(clubs, order) {
    const groups = order.map((name) => ({ name, clubs: clubs.filter((c) => (c.league || '') === name) }));
    return groups.filter((g) => g.clubs.length);
  }

  /* ---------- Hero picture: the club pennants on two ropes ---------- */

  function bunting(groups) {
    // One club from each league in turn, so every league is in the picture.
    const clubs = [];
    const longest = Math.max(0, ...groups.map((g) => g.clubs.length));
    for (let i = 0; i < longest; i++) groups.forEach((g) => { if (g.clubs[i]) clubs.push(g.clubs[i]); });
    if (!clubs.length) return '';
    const rope = (count, start, y, sag, scale, className) => {
      let flags = '';
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const x = 1400 * t;
        const top = y + 4 * sag * t * (1 - t);
        const tilt = Math.atan(4 * sag * (1 - 2 * t) / 1400) * 180 / Math.PI;
        flags += '<g transform="translate(' + x.toFixed(1) + ' ' + top.toFixed(1) + ') rotate(' + tilt.toFixed(1) +
          ') scale(' + scale + ')"><g class="flag" style="animation-delay:-' + (i * 0.7 % 5).toFixed(1) +
          's"><g transform="translate(-40 -3)">' + pennant(clubs[(i + start) % clubs.length]) + '</g></g></g>';
      }
      return '<g class="' + className + '">' + flags +
        '<path d="M0 ' + y + 'Q700 ' + (y + 2 * sag) + ' 1400 ' + y + '" fill="none" stroke="#fff" stroke-width="4"/></g>';
    };
    return '<svg viewBox="0 0 1400 400" preserveAspectRatio="xMidYMid slice">' +
      rope(14, 9, 6, 60, 0.85, 'far') + rope(9, 0, 60, 90, 1.6, 'near') + '</svg>';
  }

  /* ---------- Start ---------- */

  function showSite(site) {
    const primary = color(site.primary_color, '#2036C9');
    const accent = color(site.accent_color, '#FF5A3C');
    const root = document.documentElement.style;
    root.setProperty('--primary', primary);
    root.setProperty('--on-primary', textOn(primary));
    root.setProperty('--accent', accent);
    root.setProperty('--on-accent', textOn(accent));

    document.querySelectorAll('[data-site]').forEach((el) => {
      if (site[el.dataset.site]) el.textContent = site[el.dataset.site];
    });
    if (site.logo) $('brand-logo').innerHTML = '<img src="' + esc(imagePath(site.logo)) + '" alt="">';
    $('sample-notice').hidden = !site.show_sample_notice;
    $('copyright').textContent = '© ' + new Date().getFullYear() + (site.season ? ' · ' + site.season : '');

    const links = (site.social_links || []).filter((l) => webLink(l.url))
      .map((l) => '<a href="' + esc(l.url) + '">' + esc(l.label) + '</a>');
    if (site.contact_email) {
      links.unshift('<a href="mailto:' + esc(site.contact_email) + '">' + esc(site.contact_email) + '</a>');
    }
    $('footer-links').innerHTML = links.join('');
  }

  function prepare(clubs, teams, matches) {
    const byCode = (rows) => Object.fromEntries(rows.map((row) => [row.code, row]));
    const now = Date.now();
    const ready = [];
    matches.forEach((m) => {
      if (!m || !m.kickoff) return;
      let zone = m.timezone || 'UTC';
      let moment;
      try { moment = toMoment(m.kickoff, zone); } catch (e) { zone = 'UTC'; moment = toMoment(m.kickoff, zone); }
      if (isNaN(moment)) return;
      const off = m.status === 'postponed' || m.status === 'cancelled';
      const played = !off && isScore(m.home_score) && isScore(m.away_score);
      ready.push({ ...m, zone, moment, played, off, past: moment.getTime() < now });
    });
    ready.sort((a, b) => a.moment - b.moment);
    return {
      clubs: clubs.slice().sort((a, b) => a.name.localeCompare(b.name)),
      teams: teams.slice().sort((a, b) => a.name.localeCompare(b.name)),
      leagues: [...new Set(clubs.map((c) => c.league || ''))],
      clubByCode: byCode(clubs),
      teamByCode: byCode(teams),
      upcoming: ready.filter((m) => !m.played && !m.past),
      results: ready.filter((m) => m.played || m.past).reverse()
    };
  }

  const pages = {
    index(data, site) {
      $('about-text').innerHTML = String(site.about_text || '').split(/\n\s*\n/)
        .map((text) => '<p>' + esc(text).replace(/\n/g, '<br>') + '</p>').join('');
      $('bunting').innerHTML = bunting(byLeague(data.clubs, data.leagues));
      const next = data.upcoming.find((m) => !m.off);
      $('next-match').innerHTML = next ? nextMatch(next, data) : '';
      const others = data.upcoming.filter((m) => m !== next).slice(0, 4);
      $('upcoming').innerHTML = next && !others.length ? '' :
        list(others, (m) => matchRow(m, data), 'No matches scheduled yet.');
      $('results').innerHTML = list(data.results.slice(0, 4), (m) => matchRow(m, data), 'No results yet.');
      $('club-strip').innerHTML = list(data.clubs, (c) =>
        '<li><a href="clubs.html#' + encodeURIComponent(c.code) + '">' + badge(c) + '<span>' + esc(c.name) + '</span></a></li>',
        'No clubs yet.');
    },

    matches(data) {
      const select = $('team-filter');
      select.innerHTML += data.teams.map((t) => '<option value="' + esc(t.code) + '">' + esc(t.name) + '</option>').join('');
      const show = () => {
        const code = select.value;
        const keep = (m) => !code || m.home_team === code || m.away_team === code;
        $('upcoming').innerHTML = list(data.upcoming.filter(keep), (m) => matchRow(m, data), 'No upcoming matches.');
        $('results').innerHTML = list(data.results.filter(keep), (m) => matchRow(m, data), 'No results yet.');
      };
      const fromAddress = () => {
        const wanted = decodeURIComponent(location.hash.slice(1));
        if (data.teamByCode[wanted]) select.value = wanted;
        show();
        if (wanted === 'results') $('results-section').scrollIntoView();
      };
      select.addEventListener('change', show);
      window.addEventListener('hashchange', fromAddress);
      fromAddress();
    },

    teams(data) {
      const select = $('category-filter');
      const categories = [...new Set(data.teams.map((t) => t.category).filter(Boolean))].sort();
      select.innerHTML += categories.map((c) => '<option>' + esc(c) + '</option>').join('');
      const show = () => {
        $('team-list').innerHTML = list(data.teams.filter((t) => !select.value || t.category === select.value), (t) => {
          const club = data.clubByCode[t.club];
          return '<li>' + badge(club) + '<div><h2>' + esc(t.name) + '</h2>' +
            '<p>' + [club && club.name !== t.name && club.name, club && club.country, t.category].filter(Boolean).map(esc).join(' · ') + '</p>' +
            (t.coach ? '<p>Coach: ' + esc(t.coach) + '</p>' : '') +
            (t.description ? '<p>' + esc(t.description) + '</p>' : '') +
            '<a href="matches.html#' + encodeURIComponent(t.code) + '" aria-label="Matches of ' + esc(t.name) + '">See matches</a></div></li>';
        }, 'No teams yet.');
      };
      select.addEventListener('change', show);
      show();
    },

    clubs(data) {
      const card = (c) => {
        const teams = data.teams.filter((t) => t.club === c.code);
        const site = webLink(c.website);
        return '<li id="' + esc(c.code) + '">' + badge(c) + '<div><h3>' + esc(c.name) + '</h3>' +
          '<p class="facts">' + [c.city, c.country].filter(Boolean).map(esc).join(', ') +
          (c.founded ? ' · Founded ' + esc(c.founded) : '') + '</p>' +
          (c.description ? '<p>' + esc(c.description) + '</p>' : '') +
          (teams.length ? '<p class="team-links">' + teams.map((t) =>
            '<a href="matches.html#' + encodeURIComponent(t.code) + '">' + esc(t.name === c.name ? 'See matches' : t.name) + '</a>').join('') + '</p>' : '') +
          (site ? '<p><a href="' + esc(site) + '">Visit the club website</a></p>' : '') + '</div></li>';
      };
      $('club-list').innerHTML = byLeague(data.clubs, data.leagues).map((g) =>
        '<section class="league">' + (g.name ? '<h2>' + esc(g.name) + '</h2>' : '') +
        '<ul class="club-list">' + g.clubs.map(card).join('') + '</ul></section>').join('') || '<p class="empty">No clubs yet.</p>';
      const target = location.hash && $(decodeURIComponent(location.hash.slice(1)));
      if (target) target.scrollIntoView();
    }
  };

  Promise.all(['site', 'clubs', 'teams', 'matches'].map(load)).then(([site, clubs, teams, matches]) => {
    showSite(site);
    pages[page](prepare(clubs, teams, matches), site);
  }).catch((error) => {
    console.error(error);
    const message = document.createElement('p');
    message.className = 'notice';
    message.textContent = 'The content could not be loaded. Please refresh the page in a moment.';
    $('main').prepend(message);
  });
})();
