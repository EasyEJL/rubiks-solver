'use strict';

const min2phase = require('./vendor/min2phase.cjs');
const {phaseOne} = require('./phase-one.cjs');
let phase1FromCubie;

function initialize(tables, tailLength = 0) {
  min2phase.initFull();
  if (tables) phase1FromCubie = phaseOne(tables, tailLength);
}

function parseSolution(result) {
  const text = result.trim();
  if (text === '') return [];
  return text.startsWith('Error') ? null : text.split(/\s+/);
}

function start(facelets) {
  const search = new min2phase.Search();
  if (phase1FromCubie) search.phase1FromCubie = phase1FromCubie;
  // Start with a loose upper bound so every cube gets an answer before refinement.
  const result = search.solution(facelets, 30, 1000000, 0, 0);
  const moves = parseSolution(result);
  if (moves === null) throw new Error('Could not obtain a baseline solution: ' + result);
  return { search, moves, finished: moves.length === 0 };
}

function improve(session, probes, targetLength = 0) {
  if (session.finished || session.moves.length <= targetLength || probes <= 0) return session.moves;
  if (phase1FromCubie) session.search.phase1FromCubie = phase1FromCubie;
  // Each probe is a deterministic phase-two attempt, independent of CPU speed.
  const result = session.search.next(probes, probes, 0);
  const candidate = parseSolution(result);
  if (candidate !== null && candidate.length < session.moves.length) session.moves = candidate;
  if (result === 'Error 7') session.finished = true;
  return session.moves;
}

module.exports = { initialize, start, improve };
