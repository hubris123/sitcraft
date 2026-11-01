// The Claude models for world-building (Update world in Sitcom Garage; reading material in Lore Garage), listed from the
// lowest to the highest ESTIMATED cost. No prices are shown anywhere: they change, so the app only gives a rough order
// and tells people to check the current prices in their Anthropic Console (the user's decision, docs/lore-garage/PLAN.md).
// The default is the lowest estimated cost; the suggested careful second pass is a middle model. Finding characters,
// places and facts is a fairly simple job, so the most powerful models aren't needed.
// Order checked against Anthropic's model list (Oct 2026): the newest Haiku and Sonnet cost less than the older ones.
(function (root) {
  'use strict';
  var WORLD_MODELS = [
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', rank: 1, note: 'Recommended for world-building', isDefault: true },
    { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', rank: 2, note: 'Older small model' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', rank: 3, note: 'Suggested for a careful second pass', secondPass: true },
    { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', rank: 4, note: 'Older middle model' },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', rank: 5, note: 'Not needed for this job' },
    { id: 'claude-opus-4-8', name: 'Claude Opus 4.8', rank: 6, note: 'Not needed for this job' },
    { id: 'claude-fable-5-1', name: 'Claude Fable 5.1', rank: 7, note: 'Not needed for this job' }
  ];
  var COST_WORDS = ['', 'Lowest', 'Low', 'Medium', 'Medium–high', 'Higher', 'High', 'Highest'];
  var WARNING = 'Costs are estimates only. They’re listed from the lowest to the highest estimated cost and can change at any time. Check the current prices in your Anthropic Console before you rely on them. AI use is billed by Anthropic to your own account.';
  var api = {
    WORLD_MODELS: WORLD_MODELS, WARNING: WARNING, MAX_RANK: 7,
    DEFAULT_WORLD: WORLD_MODELS[0].id,
    SECOND_PASS: WORLD_MODELS.filter(function (m) { return m.secondPass; })[0].id,
    costWord: function (rank) { return (COST_WORDS[rank] || '') + ' est. cost'; },
    byId: function (id) { return WORLD_MODELS.filter(function (m) { return m.id === id; })[0] || null; }
  };
  root.SC_AIMODELS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
