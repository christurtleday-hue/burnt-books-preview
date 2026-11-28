/* Catalogue rights helper. Rules come from data/copyright_rules.json (copied into
 * window.CATALOG.copyrightRules at build time). This is a mechanical filter, not legal advice. */
(function (global) {
  const DEFAULT_ID = 'strict';

  function rulesOf(rules) {
    return rules || (global.window && window.CATALOG && window.CATALOG.copyrightRules) || (global.BBRights && global.BBRights._rules) || null;
  }

  function groupMap(rules) {
    const m = {};
    (rules.groups || []).forEach(g => { m[g.id] = g; });
    return m;
  }

  function metaOf(doc) {
    if (!doc) return { latestDeath: 0, publicationYear: 0, unknownDeath: false, status: null, usCopyrighted: false };
    const rm = doc.rightsMeta || {};
    return {
      latestDeath: rm.latestDeath || doc.latestDeath || 0,
      publicationYear: rm.publicationYear || doc.publicationYear || 0,
      unknownDeath: !!(rm.unknownDeath || doc.unknownDeath),
      status: rm.status || doc.rightsStatus || null,
      usCopyrighted: !!(rm.usCopyrighted || doc.usCopyrighted),
    };
  }

  function statusForGroup(meta, group, rules) {
    if (!group) return 'unverified';
    if (meta.status && meta.status[group.id]) return meta.status[group.id];
    const death = meta.latestDeath || 0;
    const pub = meta.publicationYear || 0;
    const unknown = meta.unknownDeath || !death;
    const earlyPub = rules.unknownDeathPublicationCutoff || 1900;
    if (group.id === 'us') {
      const cut = group.pdIfPublishedOnOrBefore || 1930;
      if (pub && pub <= cut) return 'pd';
      if (pub && pub > cut) return 'in-copyright';
      return 'unverified';
    }
    const cut = group.pdIfDeathOnOrBefore;
    if (death && !unknown) return death <= cut ? 'pd' : 'in-copyright';
    if (pub && pub <= earlyPub) return 'pd';
    return 'unverified';
  }

  function countryOf(code, rules) {
    if (!code || code === DEFAULT_ID || code === 'strict') return null;
    return (rules.countries || []).find(c => c.code === code) || null;
  }

  function isAvailable(doc, countryCode, rules) {
    rules = rulesOf(rules);
    if (!rules) return true;
    const meta = metaOf(doc);
    if (meta.usCopyrighted) return false;
    const groups = groupMap(rules);
    const code = countryCode || DEFAULT_ID;
    if (!code || code === DEFAULT_ID || code === 'strict') {
      const life = statusForGroup(meta, groups['life+70'], rules);
      const us = statusForGroup(meta, groups.us, rules);
      return life === 'pd' && us === 'pd';
    }
    const country = countryOf(code, rules);
    if (!country) {
      const life = statusForGroup(meta, groups['life+70'], rules);
      const us = statusForGroup(meta, groups.us, rules);
      return life === 'pd' && us === 'pd';
    }
    return statusForGroup(meta, groups[country.group], rules) === 'pd';
  }

  function statusTable(doc, rules) {
    rules = rulesOf(rules);
    const meta = metaOf(doc);
    return (rules.groups || []).map(g => ({
      id: g.id,
      name: g.name,
      status: statusForGroup(meta, g, rules),
    }));
  }

  function countryLabel(code, rules) {
    rules = rulesOf(rules);
    if (!code || code === DEFAULT_ID || code === 'strict') return (rules.defaultCatalogue || {}).label || 'Not sure yet (strictest: Australia, US and EU)';
    const c = countryOf(code, rules);
    return c ? c.name : code;
  }

  function unavailableMessage(countryCode, rules) {
    rules = rulesOf(rules);
    if (!countryCode || countryCode === DEFAULT_ID || countryCode === 'strict') {
      return 'Not available until a country is chosen where this work is public domain. The default catalogue only lists works that appear to be public domain in Australia, the United States and the European Union.';
    }
    return 'Not available in your country';
  }

  const api = {
    DEFAULT_ID,
    rulesOf,
    isAvailable,
    statusForGroup,
    statusTable,
    countryOf,
    countryLabel,
    unavailableMessage,
    metaOf,
  };
  if (typeof global.BBRights === 'undefined') global.BBRights = api;
  else Object.assign(global.BBRights, api);
})(typeof self !== 'undefined' ? self : window);
