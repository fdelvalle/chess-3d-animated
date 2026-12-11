import {Chess, type Move} from 'chess.js';
import type {AiDifficulty, PieceSymbol} from '../../shared/chess-types';

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Positional bonus table (from White's perspective; mirrored for Black)
const CENTER_BONUS = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [0, 0, 0, 20, 20, 0, 0, 0],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate()) return 0;

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r]?.[c];
      if (!piece) continue;
      const base = PIECE_VALUE[piece.type as PieceSymbol];
      const tableRow = piece.color === 'w' ? 7 - r : r;
      const posBonus = CENTER_BONUS[tableRow]?.[c] ?? 0;
      const total = base + posBonus;
      score += piece.color === 'w' ? total : -total;
    }
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    const scoreA = (a.captured ? 10 * PIECE_VALUE[a.captured as PieceSymbol] : 0) + (a.promotion ? 800 : 0);
    const scoreB = (b.captured ? 10 * PIECE_VALUE[b.captured as PieceSymbol] : 0) + (b.promotion ? 800 : 0);
    return scoreB - scoreA;
  });
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess);
  }

  const moves = orderMoves(chess.moves({verbose: true}));

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function chooseAiMove(fen: string, difficulty: AiDifficulty): Move | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({verbose: true}));
  if (moves.length === 0) return null;

  if (difficulty === 'iniciante') {
    // Prefer captures sometimes, otherwise blend top moves with randomness
    const captures = moves.filter((m) => m.captured);
    if (captures.length > 0 && Math.random() < 0.65) {
      return captures[Math.floor(Math.random() * captures.length)]!;
    }
    const pool = moves.slice(0, Math.min(moves.length, 6));
    return pool[Math.floor(Math.random() * pool.length)]!;
  }

  const depth = difficulty === 'tatico' ? 2 : 3;
  const maximizingWhite = chess.turn() === 'w';
  let bestMove = moves[0]!;
  let bestScore = maximizingWhite ? -Infinity : Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = minimax(chess, depth - 1, -Infinity, Infinity, !maximizingWhite);
    chess.undo();

    if (maximizingWhite) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }
  }

  return bestMove;
}
