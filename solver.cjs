'use strict';

const min2phase = require('./vendor/min2phase.cjs');
const {phaseOne} = require('./phase-one.cjs');
let phaseSearch;
const workLimitSignal = Symbol('two-phase work budget');

function initialize(tables, tailLength = 0, flat = false) {
  min2phase.initFull();
  if (tables) {
    phaseSearch = phaseOne(tables, tailLength);
    if (flat) phaseSearch.phase1PreMoves = require('./premoves.cjs').flatPreMoves;
  }
}

function parseSolution(result) {
  const text = result.trim();
  if (text === '') return [];
  return text.startsWith('Error') ? null : text.split(/\s+/);
}

function start(facelets, {maxPreMoves} = {}) {
  const search = new min2phase.Search();
  if (maxPreMoves !== undefined) {
    if (!Number.isInteger(maxPreMoves) || maxPreMoves < 0 || maxPreMoves > 20) {
      throw new RangeError('maxPreMoves must be an integer from 0 through 20');
    }
    search.preMoveLimit = maxPreMoves;
  }
  search.workLeft = 0x7fffffff;
  search.workLimitSignal = workLimitSignal;
  if (phaseSearch) Object.assign(search, phaseSearch);
  // Start with a loose upper bound so every cube gets an answer before refinement.
  const result = search.solution(facelets, 30, 1000000, 0, 0);
  const moves = parseSolution(result);
  if (moves === null) throw new Error('Could not obtain a baseline solution: ' + result);
  return { search, moves, finished: moves.length === 0, workUsed: 0 };
}

function improve(session, probes, targetLength = 0, maxWork = 0x7fffffff) {
  if (session.finished || session.moves.length <= targetLength || probes <= 0) return session.moves;
  if (phaseSearch) Object.assign(session.search, phaseSearch);
  // Each probe is a deterministic phase-two attempt, independent of CPU speed.
  const search = session.search;
  search.targetLength = targetLength;
  search.workLeft = maxWork;
  let result;
  try {
    result = search.next(probes, probes, 0);
  } catch (signal) {
    if (signal !== workLimitSignal) throw signal;
    // A node cap may interrupt between phase-two probes. Any solution already
    // found in this interval is complete; only its search cursor is unusable.
    result = search.moveSol ?? 'Error 8';
    session.finished = true;
  }
  session.workUsed += maxWork - Math.max(0, search.workLeft);
  const candidate = parseSolution(result);
  if (candidate !== null && candidate.length < session.moves.length) session.moves = candidate;
  if (result === 'Error 7') session.finished = true;
  return session.moves;
}

module.exports = { initialize, start, improve };
