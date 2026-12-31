// NOID Math: a lock sealed inside an expression. The model: no DOM, runs in the page and in node.
//
// The left side is the lock (x) wrapped in layers, listed innermost first:
//   { k: 'a', v }   the layer adds v (v < 0 subtracts)
//   { k: 'm', v }   the layer multiplies by v
//   { k: 'd', v }   the layer divides by v
//   { k: 'n', v: -1 }   the layer changes the sign: [n, a 5] reads 5 − x
//   { k: 'r', v: 1 }    one over what is inside: [r, m 12] reads 12 / x
//   { k: 'b', v: [2, 1] }   only innermost: a bunch of locks, 2·x + x
// so [m 3, a 4, m 2, a -5] reads 2·(3·x + 4) − 5. The right side is a whole number, after 1/a a fraction for a move or two
// (12 / x = 3, then x / 12 = 1/3), and in the later rounds some locks
// with it: rx of them, rx·x + rhs.
//
// A move is an operation of the same shape and it is done to both sides at once. On the left it meets the outermost
// layer: its inverse takes the layer off ('cancel'), an operation of the same family changes the layer's number
// ('merge'), a common factor goes through a sum ('share': (2·x + 4) / 2 is x + 2), anything else becomes one more
// layer ('wrap'). Nothing is ever simplified for the player beyond that: the way in is from the outside, layer by layer.
// Locks have a move of their own, { k: 'x', v }: v locks are taken from both sides ('takeaway'), and with v = 0 a bunch
// becomes one product ('fuse'): 2·x + x is 3·x.
//
// A system is two equations about two locks, x and y. The first one is the expression above with a layer { k: 'y', v }
// in it, which adds v of the other locks. The second one, sys: { layers, rhs, rx }, is about y alone at the left and has
// a number, or some x and a number, at the right. A move with `on: 1` is done to the second equation. When nothing is
// left round its y ('ready') it says what y is, and { k: 'y' } puts that in the place of y in the first ('put'):
// one equation with one lock is left, and it opens as ever.
//
// In a free system (sys: { pair: [line, line] }, no layers) both equations are open and the player chooses: which one to
// simplify, for which lock, and what to put where. A line { a, b, n, ra, rb, r } reads a·x + b·y + n = ra·x + rb·y + r. The
// dial does a line's both sides at once, `on` being the line. { k: 'x', z, side } takes the locks z of one side away
// from both, so they turn up at the other. A line that says what z is (z alone at the left) goes to where z stands in the
// other line: { k: 'y' }, and it stays, for what is found there comes back into it. { k: 's', v } adds the other line to this one, or takes it away for
// v = -1. It is open when a line says x = a number.
(function (root) {
  'use strict';

  const PRIMES = [2, 3, 5, 7, 11, 13];
  // the locks of a free system, and where their numbers stand in a line of it: at the left, at the right
  const LS = { x: 'a', y: 'b', z: 'c' }, RS = { x: 'ra', y: 'rb', z: 'rc' }, VARS = ['x', 'y', 'z'], NUMS = ['a', 'b', 'c', 'n', 'ra', 'rb', 'rc', 'r'];

  // What a level is made of. d: how many layers. kinds: 'a' sums only, 'md' products only, 'flat' a product then a
  // sum (no brackets yet), 'any' free order. segs and primes are the joystick: sums go by powers of two, products by
  // primes. acts: the most moves one layer may take (13 is 8 + 4 + 1 and 12 is 2·2·3, three moves). nest: brackets the task must have.
  // cap: the largest right side. neg: the right side may go below zero on the way. flip: tasks may subtract the lock
  // (5 − x) and the joystick has ± in its middle, both sides times −1. recip: tasks may divide by the lock (12 / x), and
  // 1/a stands beside the ±. minus: the lock and the task go below zero too.
  // The place of a level in this list is its name in the saves, so new ones are added at the end; in which topic and in what order they
  // are played is told by TOPICS. as: the old level a new one is as hard as.
  const LEVELS = [
    { d: [1, 1], kinds: 'a',    segs: [1, 2],            primes: [],                    x: [1, 5],   acts: 2, nest: 0, cap: 12 },   // x + 2 = 5
    { d: [1, 1], kinds: 'a',    segs: [1, 2, 4],         primes: [],                    x: [1, 9],   acts: 2, nest: 0, cap: 20 },    // x − 3 = 4
    { d: [1, 1], kinds: 'md',   segs: [1, 2, 4],         primes: [2, 3],                x: [1, 6],   acts: 2, nest: 0, cap: 24 },    // 2·x = 6
    { d: [2, 2], kinds: 'flat', segs: [1, 2, 4],         primes: [2, 3],                x: [1, 8],   acts: 2, nest: 0, cap: 40 },    // 2·x + 3 = 9
    { d: [2, 2], kinds: 'any',  segs: [1, 2, 4],         primes: [2, 3],                x: [1, 9],   acts: 3, nest: 1, cap: 60 },    // 2·(x + 3) = 10
    { d: [3, 3], kinds: 'any',  segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 10],  acts: 3, nest: 1, cap: 100 },
    { d: [3, 4], kinds: 'any',  segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 12],  acts: 3, nest: 1, cap: 150, neg: true, flip: true },
    { d: [4, 4], kinds: 'any',  segs: [1, 2, 4, 8, 16],  primes: [2, 3, 5, 7],          x: [1, 12],  acts: 4, nest: 2, cap: 300, neg: true, flip: true },
    { d: [4, 5], kinds: 'any',  segs: [1, 2, 4, 8, 16],  primes: [2, 3, 5, 7],          x: [-9, 12], acts: 4, nest: 2, cap: 400, neg: true, flip: true, minus: true },
    { d: [5, 6], kinds: 'any',  segs: [1, 2, 4, 8, 16],  primes: [2, 3, 5, 7, 11],      x: [-9, 15], acts: 4, nest: 2, cap: 600, neg: true, flip: true, recip: true, minus: true },
    { d: [6, 6], kinds: 'any',  segs: [1, 2, 4, 8, 16],  primes: [2, 3, 5, 7, 11, 13],  x: [-12, 15], acts: 4, nest: 3, cap: 999, neg: true, flip: true, recip: true, minus: true },
    // a new thought begins with small numbers again: the same lock several times, first at the left, then on both sides
    { d: [2, 2], kinds: 'bunch', segs: [1, 2, 4, 8],     primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 100 },    // x + x + 3 = 11
    { d: [2, 2], kinds: 'both', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 100 },    // 3·x + 2 = x + 10
    // systems, simple at first: the second lock turns out to be a number, then it is told by the first lock
    { d: [2, 3], kinds: 'sys',  segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 100 },    // y + 3 = 8, 2·x + y = 11
    { d: [2, 3], kinds: 'put',  segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 100 },    // y = x + 2, x + y = 10
    // the lock divides: 1/a turns both sides over
    { d: [3, 3], kinds: 'over', in: false, segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 12],  acts: 4, nest: 0, cap: 99, neg: true, flip: true, recip: true },    // 24 / x + 1 = 9
    { d: [1, 1], kinds: 'a',    segs: [1, 2, 4, 8, 16],  primes: [],                    x: [1, 20],  acts: 3, nest: 0, cap: 60, as: 2 },     // x + 21 = 34
    { d: [1, 1], kinds: 'md',   segs: [1, 2, 4],         primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 150, as: 3 },    // 30·x = 120
    { d: [1, 1], kinds: 'md',   segs: [1, 2, 4],         primes: [2, 3, 5, 7, 11],      x: [1, 12],  acts: 3, nest: 0, cap: 600, as: 5, rich: 1 },    // 63·x = 441
    { d: [1, 1], kinds: 'a',    segs: [1, 2, 4, 8],      primes: [],                    x: [-9, 9],  acts: 3, nest: 0, cap: 30, neg: true, minus: true, below: true, as: 3 },     // x + 9 = 5
    { d: [2, 3], kinds: 'bunch', segs: [1, 2, 4, 8],     primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 100, less: true, as: 11 },    // 5·x − 2·x + 4 = 13
    { d: [2, 2], kinds: 'both', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 100, wide: true, as: 12 },    // 4·x + x + 3 = 2·x + 24
    { d: [3, 3], kinds: 'over', in: true, segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 12],  acts: 4, nest: 0, cap: 99, neg: true, flip: true, recip: true, as: 15 },     // 24 / (x + 2) = 4
    { d: [4, 4], kinds: 'over', segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 12],  acts: 4, nest: 0, cap: 99, neg: true, flip: true, recip: true, as: 15 },     // 24 / (x + 2) + 5 = 9
    { d: [2, 3], kinds: 'put',  segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 150, many: true, as: 14 },    // y = x + 2, x + 3·y = 14
    { d: [2, 3], kinds: 'put',  segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 200, wrap: true, as: 14 },    // y = x + 2, 2·(x + y) + 3 = 19
    // both equations are open. co: the numbers with the locks, small ones first; one line at least has a lock by itself (lone)
    { d: [2, 2], kinds: 'pair', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 40, neg: true, flip: true, co: [1, 1, 2], lone: true, twin: true, as: 14, rich: 1 },    // x + y = 10, x − y = 2
    { d: [2, 2], kinds: 'pair', segs: [1, 2, 4, 8, 16],  primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 60, neg: true, flip: true, co: [1, 2, 3, 4], lone: true, free: true, as: 14 },    // 2·x + 3·y = 16, x − y + 4 = 7
    { d: [2, 2], kinds: 'pair', segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 60, neg: true, flip: true, co: [2, 3, 4, 5], sum: 1, as: 14, rich: 2 },    // 2·x + 3·y = 19, 5·x − 3·y = 16
    { d: [2, 2], kinds: 'pair', segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 60, neg: true, flip: true, co: [2, 3, 4, 5], sum: 2, as: 14, rich: 2 },    // 3·x + 2·y = 16, 3·x − 4·y = 4
    // longer ladders for the first topics. rich: so many times more the stack is doubled, for numbers that are hard by themselves
    { d: [1, 1], kinds: 'a', segs: [1, 2, 4, 8], primes: [], x: [1, 12], acts: 2, nest: 0, cap: 30, as: 1 },    // x + 12 = 20
    { d: [1, 1], kinds: 'a', segs: [1, 2, 4, 8, 16, 32], primes: [], x: [1, 30], acts: 3, nest: 0, cap: 120, as: 3, rich: 1 },    // x + 37 = 61
    { d: [2, 2], kinds: 'take', segs: [1, 2, 4, 8], primes: [], x: [1, 9], acts: 2, nest: 0, cap: 40, neg: true, flip: true, as: 4 },    // 12 − x = 5
    { d: [1, 1], kinds: 'a', segs: [1, 2, 4, 8, 16, 32], primes: [], x: [5, 60], acts: 4, nest: 0, cap: 220, as: 3, rich: 2 },    // x + 88 = 132
    { d: [2, 2], kinds: 'take', segs: [1, 2, 4, 8, 16, 32], primes: [], x: [5, 40], acts: 4, nest: 0, cap: 220, neg: true, flip: true, as: 5, rich: 1 },    // 73 − x = 37
    { d: [1, 1], kinds: 'd', segs: [1, 2, 4], primes: [2, 3], x: [1, 9], acts: 2, nest: 0, cap: 24, as: 3 },    // x / 3 = 4
    { d: [1, 1], kinds: 'md', segs: [1, 2, 4], primes: [2], x: [1, 9], acts: 4, nest: 0, cap: 300, as: 3 },    // 16·x = 112
    { d: [2, 2], kinds: 'mix', segs: [1, 2, 4], primes: [2, 3, 5], x: [1, 12], acts: 2, nest: 0, cap: 60, as: 4 },    // x·3 / 4 = 6
    { d: [2, 2], kinds: 'mix', segs: [1, 2, 4], primes: [2, 3, 5, 7], x: [1, 20], acts: 3, nest: 0, cap: 300, as: 6, rich: 1 },    // x·15 / 14 = 30
    { d: [1, 1], kinds: 'md', segs: [1, 2, 4], primes: [2, 3, 5, 7, 11, 13], x: [2, 15], acts: 3, nest: 0, cap: 990, as: 7, rich: 2 },    // 78·x = 624
    { d: [2, 2], kinds: 'flat', segs: [1, 2, 4, 8], primes: [2, 3, 5], x: [1, 10], acts: 3, nest: 0, cap: 120, as: 4 },    // 10·x + 13 = 83
    { d: [2, 2], kinds: 'any', segs: [1, 2, 4, 8], primes: [2, 3, 5], x: [1, 10], acts: 3, nest: 1, cap: 180, as: 5 },    // 6·(x + 11) = 90
    { d: [3, 3], kinds: 'any', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [1, 12], acts: 3, nest: 1, cap: 300, as: 6 },    // 7·(x + 19) − 24 = 151
    { d: [4, 4], kinds: 'any', segs: [1, 2, 4, 8], primes: [2, 3, 5], x: [1, 12], acts: 3, nest: 1, cap: 300, as: 6 },    // (3·x + 7) / 2 − 5 = 6
    { d: [5, 5], kinds: 'any', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [1, 12], acts: 3, nest: 2, cap: 500, as: 8 },    // five layers, two pairs of brackets
    { d: [1, 1], kinds: 'md', segs: [1, 2, 4, 8], primes: [2, 3, 5], x: [-9, -1], acts: 2, nest: 0, cap: 99, neg: true, minus: true, as: 3 },    // 3·x = −12
    { d: [2, 2], kinds: 'flat', segs: [1, 2, 4, 8], primes: [2, 3, 5], x: [-9, -1], acts: 2, nest: 0, cap: 60, neg: true, minus: true, below: true, as: 4 },    // 2·x + 9 = 3
    { d: [2, 2], kinds: 'any', segs: [1, 2, 4, 8], primes: [2, 3, 5], x: [-9, 6], acts: 3, nest: 1, cap: 120, neg: true, minus: true, below: true, as: 5 },    // 3·(x + 2) = −9
    { d: [3, 3], kinds: 'any', segs: [1, 2, 4, 8], primes: [2, 3, 5], x: [-9, 9], acts: 3, nest: 0, cap: 120, neg: true, flip: true, minus: true, as: 6 },    // 5 − 2·x = 11
    { d: [5, 5], kinds: 'any', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [-12, 12], acts: 4, nest: 2, cap: 500, neg: true, flip: true, minus: true, as: 8, rich: 1 },    // five layers either side of zero
    { d: [6, 6], kinds: 'any', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7, 11], x: [-12, 15], acts: 4, nest: 2, cap: 800, neg: true, flip: true, minus: true, as: 9, rich: 1 },    // six of them
    { d: [2, 2], kinds: 'bunch', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [2, 15], acts: 3, nest: 0, cap: 220, as: 11, rich: 1 },    // 3·x + 2·x + 28 = 83
    { d: [2, 3], kinds: 'bunch', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [2, 15], acts: 3, nest: 0, cap: 220, less: true, as: 11, rich: 1 },    // 7·x − 2·x − 19 = 41
    { d: [2, 2], kinds: 'both', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [2, 15], acts: 3, nest: 0, cap: 220, as: 12, rich: 1 },    // 7·x + 5 = 2·x + 70
    { d: [2, 2], kinds: 'both', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [2, 15], acts: 3, nest: 0, cap: 220, wide: true, as: 12, rich: 1 },    // 5·x + x + 7 = 2·x + 55
    { d: [2, 2], kinds: 'over', segs: [1, 2, 4, 8], primes: [2, 3, 5, 7, 11], x: [1, 16], acts: 4, nest: 0, cap: 99, neg: true, flip: true, recip: true, as: 15, rich: 2 },    // 44 / x = 4
    { d: [3, 3], kinds: 'over', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7, 11], x: [1, 16], acts: 4, nest: 0, cap: 99, neg: true, flip: true, recip: true, as: 15, rich: 1 },    // 42 / (x + 9) = 3
    { d: [4, 4], kinds: 'over', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7, 11], x: [1, 16], acts: 4, nest: 0, cap: 99, neg: true, flip: true, recip: true, as: 15, rich: 2 },    // 40 / (x − 4) + 19 = 27
    { d: [5, 5], kinds: 'any', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7], x: [1, 12], acts: 4, nest: 2, cap: 500, neg: true, flip: true, as: 8 },    // five layers
    { d: [6, 6], kinds: 'any', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7, 11], x: [1, 15], acts: 4, nest: 2, cap: 800, neg: true, flip: true, recip: true, as: 9 },    // six layers
    { d: [7, 7], kinds: 'any', segs: [1, 2, 4, 8, 16], primes: [2, 3, 5, 7, 11, 13], x: [-12, 15], acts: 4, nest: 3, cap: 999, neg: true, flip: true, recip: true, minus: true, as: 10, rich: 1 },    // seven layers
    // odd dials: the numbers of the dial are not the usual ones, so the way to a sum has to be found anew: 2 is 3 − 1, 1 is 5 − 2 − 2
    { d: [1, 1], kinds: 'a', segs: [1, 3, 9], primes: [], x: [1, 12], acts: 3, nest: 0, cap: 45, as: 2 },    // weights of a balance: 1, 3, 9
    { d: [1, 1], kinds: 'a', segs: [1, 4, 16], primes: [], x: [1, 20], acts: 4, nest: 0, cap: 70, as: 3, rich: 1 },    // 1, 4, 16
    { d: [1, 1], kinds: 'a', segs: [2, 5], primes: [], x: [1, 15], acts: 4, nest: 0, cap: 50, as: 3, rich: 1 },    // there is no 1: 1 is 5 − 2 − 2
    { d: [1, 1], kinds: 'a', segs: [1, 3, 9, 27], primes: [], x: [1, 30], acts: 4, nest: 0, cap: 120, as: 3, rich: 1 },    // all the weights up to 40
    { d: [1, 1], kinds: 'a', segs: [3, 5], primes: [], x: [1, 20], acts: 4, nest: 0, cap: 60, as: 3, rich: 2 },    // 1 is 3 + 3 − 5
    { d: [1, 1], kinds: 'a', segs: [1, 10, 100], primes: [], x: [5, 99], acts: 4, nest: 0, cap: 400, most: 400, as: 3, rich: 2 },    // 99 is 100 − 1
    { d: [1, 1], kinds: 'a', segs: [4, 7], primes: [], x: [1, 20], acts: 4, nest: 0, cap: 60, as: 4, rich: 2 },    // 1 is 4 + 4 − 7
    { d: [2, 2], kinds: 'any', segs: [1, 3, 9], primes: [2, 3], x: [1, 12], acts: 3, nest: 1, cap: 150, as: 5, rich: 2 },    // 2·(x + 5) = 24 with 1, 3, 9
    { d: [3, 3], kinds: 'any', segs: [3, 5], primes: [2, 3], x: [1, 12], acts: 3, nest: 1, cap: 200, as: 6, rich: 2 },    // 2·(x + 2) − 7 = 9 with 3 and 5
    // systems again. box: so many lines have something round their locks, deep: so many layers of it
    { d: [3, 3], kinds: 'pair', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 60, neg: true, flip: true, co: [1, 1, 2, 3], lone: true, box: 1, round: 1, as: 14, rich: 1 },    // 2·(x + y) = 16, x − y = 2
    { d: [3, 3], kinds: 'pair', segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 90, neg: true, flip: true, co: [1, 1, 2, 3], lone: true, box: 2, round: 2, as: 14, rich: 2 },    // 3·(x + y) − 4 = 26, (x − y) / 2 + 5 = 6
    // three equations with three locks. shape: which locks stand where
    { d: [3, 3], kinds: 'trio', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 2, nest: 0, cap: 40, neg: true, flip: true, co: [1, 1, 2, 3], shape: 'steps', as: 14, rich: -1 },    // 2·z = 8, y + z = 9, x + y + z = 15
    { d: [3, 3], kinds: 'trio', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 40, neg: true, flip: true, co: [1, 1, 2, 3], shape: 'full', as: 14, rich: 1 },    // x + y + z = 14, x + y = 9, y − z = 1
    { d: [3, 3], kinds: 'trio', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 40, neg: true, flip: true, co: [1, 1, 2, 3], shape: 'ring', as: 14, rich: 1 },    // x + y = 7, y + z = 9, x + z = 8
    { d: [3, 3], kinds: 'trio', segs: [1, 2, 4, 8],      primes: [2, 3, 5],             x: [1, 9],   acts: 3, nest: 0, cap: 60, neg: true, flip: true, co: [1, 1, 2], shape: 'all', sum: 1, as: 14, rich: 2 },    // x + y + z = 14, x − y + z = 4, 2·x + y − z = 7
    { d: [3, 3], kinds: 'trio', segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 90, neg: true, flip: true, co: [1, 1, 2, 3], shape: 'full', box: 2, round: 2, as: 14, rich: 2 },    // 2·(x + y + z) = 28, 3·(x + y) − 7 = 20, y − z = 1
    { d: [3, 3], kinds: 'trio', segs: [1, 2, 4, 8],      primes: [2, 3, 5, 7],          x: [1, 9],   acts: 3, nest: 0, cap: 99, neg: true, flip: true, co: [1, 2, 3], shape: 'all', sum: 1, box: 1, round: 1, as: 14, rich: 2 },    // x + y + z = 16, 2·(x + y + 3·z) = 60, 3·x + 2·y + z = 28
    // the first step of a thought by itself, no number beside the locks (bare)
    { d: [1, 1], kinds: 'bunch', bare: true, segs: [1, 2, 4], primes: [2, 3, 5], x: [1, 9], acts: 1, nest: 0, cap: 60, as: 3 },    // 2·x + x = 12
    { d: [1, 1], kinds: 'both', bare: true, segs: [1, 2, 4], primes: [2, 3, 5], x: [1, 9], acts: 1, nest: 0, cap: 60, as: 3 },    // 3·x = x + 8
  ];
  // The map is a tree of four floors: a section is how the lock stands in the task (one lock, taken away or underneath, the
  // same one several times, several of them), a topic is the way it is set free, a unit is one new thought, and a round is
  // practice in it. Larger numbers and longer tasks make no topic: they are rounds. In a unit the rounds go from the
  // simple to the hard; the first ones (way, two if nothing is said) are the road, the others are there for who wants more of it: the
  // road goes on to the next thought without them. peak: a summit, everything of the section at once; side: a branch
  // away from the road. The road passes by both. from: what a topic grows out of, for the lines of the map; they advise, only the price locks.
  const TREE = [
    { id: 'one', ru: 'Один замок', en: 'One lock', topics: [
      { id: 'sums', ru: 'Плюс и минус', en: 'Plus and minus', units: [
        ['Один шаг', 'One step', [0]], ['Собрать число', 'Build a number', [1, 30, 16, 31, 33]]] },
      { id: 'times', ru: 'Умножай и дели', en: 'Times and divide', from: ['sums'], units: [
        ['Обратный ход', 'Undo it', [2, 35]], ['По частям', 'Part by part', [17, 36, 18, 39]], ['Сверху и снизу', 'Above and below', [37, 38]]] },
      { id: 'nest', ru: 'Слои и скобки', en: 'Layers, brackets', from: ['times'], units: [
        ['Два слоя', 'Two layers', [3, 40]], ['Замок в скобке', 'Lock in brackets', [4, 41]], ['Три слоя', 'Three layers', [5, 42]], ['Еще слои', 'More layers', [43, 44], 1]] }] },
    { id: 'sign', ru: 'Знак и переворот', en: 'Sign and flip', topics: [
      { id: 'below', ru: 'Ниже нуля', en: 'Below zero', from: ['nest'], units: [
        ['Через ноль', 'Past zero', [19, 45]], ['Слои ниже нуля', 'Layers below zero', [46, 47]]] },
      { id: 'minus', ru: 'Минус у замка', en: 'Minus the lock', from: ['below'], units: [
        ['Сменить знак', 'Change the sign', [32, 34]], ['Минус в слоях', 'Minus in layers', [48, 6]]] },
      { id: 'over', ru: 'Замок внизу', en: 'Lock below', from: ['nest'], units: [
        ['Перевернуть', 'Turn it over', [55]], ['Что раньше?', 'Which first?', [15, 22, 56], 3], ['Снять дважды', 'Peel twice', [23, 57]]] },
      { id: 'tower', ru: 'Башня', en: 'Tower', peak: true, from: ['below', 'minus', 'over'], units: [
        ['Без минуса', 'No minus', [7]], ['Найди минус', 'Find the minus', [58, 8, 49]], ['До вершины', 'To the top', [9, 59, 10, 50, 60]]] }] },
    { id: 'same', ru: 'Одинаковые замки', en: 'Same locks', topics: [
      { id: 'many', ru: 'Собрать замки', en: 'Collect locks', from: ['nest'], units: [
        ['Сосчитать замки', 'Count the locks', [78, 11, 51], 3], ['Лишние замки', 'Locks taken away', [20, 52]]] },
      { id: 'both', ru: 'С двух сторон', en: 'Both sides', from: ['many'], units: [
        ['Убрать поровну', 'Remove equally', [79, 12, 53]], ['Собрать и убрать', 'Collect, remove', [21, 54]]] }] },
    { id: 'apart', ru: 'Разные замки', en: 'Different locks', topics: [
      { id: 'put', ru: 'Подстановка', en: 'Put it in', from: ['nest'], units: [
        ['Узнать и вставить', 'Find and put in', [13]], ['Заменить замок', 'Swap the lock', [14, 24]], ['Замена в скобке', 'Swap in brackets', [25]]] },
      { id: 'sys', ru: 'Сложить строки', en: 'Add the lines', from: ['put'], units: [
        ['Готовая пара', 'A ready pair', [26, 28]], ['Сделать пару', 'Make a pair', [29]], ['Прибрать строки', 'Tidy the lines', [27, 70, 71]]] },
      { id: 'trio', ru: 'Три замка', en: 'Three locks', from: ['sys'], units: [
        ['Цепочка', 'Chain', [72]], ['Строка в строке', 'Line in a line', [73]], ['Из трех две', 'Three into two', [74, 75]], ['Прибрать три', 'Tidy all three', [77, 76]]] }] },
    { id: 'dial', ru: 'Хитрый пульт', en: 'Odd dial', side: true, topics: [
      { id: 'odd', ru: 'Хитрый пульт', en: 'Odd dial', from: ['sums'], units: [
        ['Другие шаги', 'Other steps', [61, 64, 62, 66]], ['Без единицы', 'No ones', [63, 65, 67]], ['Пульт и слои', 'Dial and layers', [68, 69]]] }] },
  ];
  const TOPICS = TREE.flatMap((s, sec) => s.topics.map(t => ({ id: t.id, ru: t.ru, en: t.en, from: t.from || [], sec, off: !!(s.side || t.peak), peak: !!t.peak, rounds: t.units.flatMap(u => u[2]), units: t.units.map(([ru, en, rounds, way = 2]) => ({ ru, en, rounds, way: Math.min(way, rounds.length) })) })));
  const ORDER = TOPICS.flatMap(t => t.rounds);
  const topicOf = level => TOPICS.findIndex(t => t.rounds.includes(level));
  const placeOf = level => { const t = topicOf(level); if (t < 0) return null; const u = TOPICS[t].units.findIndex(u => u.rounds.includes(level)); return [t, u, TOPICS[t].units[u].rounds.indexOf(level)]; };      // topic, unit, round in the unit
  const nameOf = level => { const p = placeOf(level); return p ? p.map(n => n + 1).join('.') : '?'; };      // 7.2.1: the first round of the second unit of the seventh topic
  // The road: from a round to the next one of its unit, from the last one of the road in it to the next thought, from a topic to the next topic that
  // is not a summit or a branch. Who has gone beyond the road in a unit goes on there to its end. At the end of a summit, a branch or everything: none
  const nextOf = level => {
    const [t, u, i] = placeOf(level), T = TOPICS[t], U = T.units[u]; if (i + 1 < U.rounds.length && i + 1 != U.way) return U.rounds[i + 1];
    if (T.units[u + 1]) return T.units[u + 1].rounds[0]; const N = T.off ? null : TOPICS.slice(t + 1).find(o => !o.off); return N ? N.rounds[0] : null;
  };
  const ROAD = []; for (let k = ORDER[0]; k != null; k = nextOf(k)) ROAD.push(k);
  const moreOf = level => { const [t, u, i] = placeOf(level), U = TOPICS[t].units[u]; return i + 1 == U.way && U.rounds[i + 1] != null ? U.rounds[i + 1] : null; };      // the harder one the road passes by
  const prevOf = level => ORDER[ORDER.indexOf(level) - 1];

  // The picture of each level on the map of rounds: one example a player should expect there once the round is warm.
  const SHOW = [
    [[['a', 2]], 3],
    [[['a', -6]], 9],
    [[['m', 6]], 4],
    [[['m', 2], ['a', 3]], 5],
    [[['a', 3], ['m', 4]], 4],
    [[['a', 7], ['m', 6], ['a', -9]], 4],
    [[['n', -1], ['a', 12], ['m', 3], ['a', 7]], 5],
    [[['a', 5], ['m', 14], ['a', -21], ['d', 15]], 4],
    [[['a', 2], ['m', 3], ['a', 5], ['d', 2]], -9],
    [[['n', -1], ['a', 14], ['m', 11], ['a', -15], ['d', 7], ['a', -20]], 5],
    [[['a', 20], ['m', 13], ['a', 11], ['d', 5], ['a', -21], ['m', 3]], -7],
    [[['b', [1, 1, 1]], ['a', 4]], 2],
    [[['m', 5], ['a', 3]], 4, 2],
    [[['m', 2], ['y', 1]], 3, 0, [[['a', 3]], 5]],
    [[['y', 1]], 4, 0, [[], 6, 1]],
    [[['r', 1], ['m', 24], ['a', 1]], 3],
    [[['a', 21]], 13],
    [[['m', 30]], 4],
    [[['m', 63]], 7],
    [[['a', 9]], -4],
    [[['b', [5, -2]], ['a', 4]], 3],
    [[['b', [4, 1]], ['a', 3]], 7, 2],
    [[['a', 2], ['r', 1], ['m', 24]], 4],
    [[['a', 2], ['r', 1], ['m', 24], ['a', 5]], 4],
    [[['y', 3]], 2, 0, [[], 4, 1]],
    [[['y', 1], ['m', 2], ['a', 3]], 3, 0, [[], 5, 1]],
    [[[1, 1], [1, -1]], 6, 4],
    [[[2, 3], [1, -1, 4]], 5, 2],
    [[[2, 3], [5, -3]], 5, 3],
    [[[3, 2], [3, -4]], 4, 2],
    [[['a', 12]], 8],
    [[['a', 37]], 24],
    [[['n', -1], ['a', 12]], 7],
    [[['a', 88]], 44],
    [[['n', -1], ['a', 73]], 36],
    [[['d', 3]], 12],
    [[['m', 16]], 7],
    [[['m', 3], ['d', 4]], 8],
    [[['m', 15], ['d', 14]], 28],
    [[['m', 78]], 8],
    [[['m', 10], ['a', 13]], 7],
    [[['a', 11], ['m', 6]], 4],
    [[['a', 19], ['m', 7], ['a', -24]], 6],
    [[['m', 3], ['a', 7], ['d', 2], ['a', -5]], 5],
    [[['a', 9], ['m', 4], ['a', -12], ['d', 5], ['a', 17]], 4],
    [[['m', 3]], -4],
    [[['m', 2], ['a', 9]], -3],
    [[['a', 2], ['m', 3]], -5],
    [[['m', 2], ['n', -1], ['a', 5]], -3],
    [[['a', -3], ['m', 4], ['a', 12], ['d', 7], ['a', -20]], 7],
    [[['m', 5], ['a', 9], ['d', 2], ['a', 11], ['m', 3], ['a', -25]], -7],
    [[['b', [3, 2]], ['a', 28]], 11],
    [[['b', [7, -2]], ['a', -19]], 12],
    [[['m', 7], ['a', 5]], 13, 2],
    [[['b', [5, 1]], ['a', 7]], 12, 2],
    [[['r', 1], ['m', 44]], 11],
    [[['a', 9], ['r', 1], ['m', 42]], 5],
    [[['a', -4], ['r', 1], ['m', 40], ['a', 19]], 9],
    [[['n', -1], ['a', 14], ['m', 6], ['a', -9], ['d', 5]], 5],
    [[['a', 4], ['m', 11], ['a', -20], ['d', 7], ['a', 9], ['m', 4]], 8],
    [[['m', 3], ['a', 11], ['d', 13], ['a', 13], ['m', 4], ['a', -25], ['d', 7]], 5],
    [[['a', 5]], 4],
    [[['a', 11]], 6],
    [[['a', 6]], 3],
    [[['a', 25]], 14],
    [[['a', 7]], 8],
    [[['a', 98]], 47],
    [[['a', 10]], 5],
    [[['a', 5], ['m', 2]], 7],
    [[['a', 2], ['m', 2], ['a', -7]], 6],
    lines([5, 3], [1, 1, 0, ['m', 2]], [1, -1]),
    lines([6, 4], [1, 1, 0, ['m', 3], ['a', -4]], [1, -1, 0, ['d', 2]]),
    lines([6, 5, 4], [0, 0, 2], [0, 1, 1], [1, 1, 1]),
    lines([5, 4, 3], [1, 1, 1], [1, 1], [0, 1, -1]),
    lines([3, 4, 5], [1, 1], [0, 1, 1], [1, 0, 1]),
    lines([4, 5, 6], [1, 1, 1], [1, -1, 1], [2, 1, -1]),
    lines([6, 5, 3], [1, 1, 1, ['m', 2]], [1, 1, 0, ['m', 3], ['a', -7]], [0, 1, -1]),
    lines([3, 6, 7], [1, 1, 1], [1, 1, 3, ['m', 2]], [3, 2, 1]),
    [[['b', [2, 1]]], 4],
    [[['m', 3]], 4, 1],
  ].map(q => q.layers ? q : (([L, x, rx, y]) => Array.isArray(L[0]) && typeof L[0][0] == 'number' ? twin(x, rx, L.map(([a, b, n]) => lineOf(a, b, n || 0, x, rx))) : task(layersOf(L), x, rx, y && { layers: layersOf(y[0]), y: y[1], rx: y[2] || 0 }))(q));
  const MAXL = LEVELS.length - 1;
  // the picture of a free system: the numbers of its locks, then its lines, each the numbers with the locks and the layers round them
  function lines([x, y, z], ...lines) { return twin(x, y, lines.map(([a, b, c, ...w]) => lineAt({ a, b, c: c || 0, w: layersOf(w) }, { x, y, z })), z); }
  function layersOf(L) { return L.map(([k, v]) => ({ k, v })); }
  // a task from its layers and the codes of its locks: the right sides are worked out. two: { layers, y, rx }
  function task(layers, x, rx, two) {
    rx = rx || 0; const t = { layers, x, rx, rhs: value(layers, x, two && two.y) - rx * x };
    if (two) { t.y = two.y; t.sys = { layers: two.layers, rx: two.rx || 0, rhs: value(two.layers, two.y) - (two.rx || 0) * x }; }
    return t;
  }
  // a line of a free system that is true for x and y, and a task of two of them
  function lineOf(a, b, n, x, y, ra, rb) { ra = ra || 0; rb = rb || 0; return { a, b, n, ra, rb, r: a * x + b * y + n - ra * x - rb * y }; }
  // the same with everything a line can have: l is { a, b, c, w }, at the numbers of its locks, and the right side is worked out
  function lineAt(l, at) { const o = whole(l); o.r = value(o.w, VARS.reduce((s, z) => s + o[LS[z]] * (at[z] || 0), o.n)); return o; }
  function twin(x, y, pair, z) { return Object.assign({ layers: [], x, y, rx: 0, rhs: 0, sys: { pair } }, z == null ? {} : { z }); }
  const KMAX = 99;      // no layer carries a number larger than this

  function cfg(level) {
    const c = LEVELS[Math.max(0, Math.min(MAXL, level | 0))];
    return Object.assign({ level: Math.max(0, Math.min(MAXL, level | 0)), lim: Math.min(999, c.cap * 2), deep: c.d[1] + 2, neg: false, flip: false, recip: false, minus: false, as: level }, c);
  }

  // ---- sums out of the joystick's numbers ----
  // the fewest signed moves that make n out of segs: 3 is 2 + 1, 7 is 8 − 1. Returns the moves, largest first.
  const pathMemo = {};
  function addPath(n, segs) {
    const key = segs.join() + ':' + n;
    if (pathMemo[key]) return pathMemo[key].slice();
    const lim = Math.abs(n) + 2 * segs[segs.length - 1], from = { 0: null }, q = [0];
    let found = n == 0;
    for (let i = 0; i < q.length && !found; i++) {
      const at = q[i];
      for (const m of segs.map(s => n < 0 ? -s : s).concat(segs.map(s => n < 0 ? s : -s))) {      // towards n first: 3 is 2 + 1 rather than 4 − 1
        const to = at + m;
        if (Math.abs(to) > lim || to in from) continue;
        from[to] = [at, m]; q.push(to);
        if (to == n) found = true;
      }
    }
    const out = [];
    for (let at = n; found && from[at]; at = from[at][0]) out.push(from[at][1]);
    out.sort((a, b) => b - a);      // what adds goes first: on the way the right side dips as little as possible
    pathMemo[key] = out;
    return out.slice();
  }
  const addCost = (n, segs) => addPath(n, segs).length;

  function factors(n) {
    const out = [];
    for (const p of PRIMES) while (n % p == 0) { out.push(p); n /= p; }
    return n == 1 ? out : null;
  }

  // ---- reading an expression ----
  function clone(L) { return L.map(l => ({ k: l.k, v: l.k == 'b' ? l.v.slice() : l.v })); }
  function total(a) { return a.reduce((s, v) => s + v, 0); }
  const sumlike = l => l.k == 'a' || l.k == 'b' || l.k == 'y';
  const copySys = s => s && (s.pair ? { pair: s.pair.map(whole) } : { layers: clone(s.layers), rhs: s.rhs, rx: s.rx });
  const ready = s => !!s && !s.pair && !s.layers.length;      // the second equation says what y is
  // how deep the lock is: what the stake counts. A bunch is two layers, for it is joined first and divided then
  // again. In a system the layers of the second equation count too, putting y in its place is one more, and then
  // comes what the first equation looks like after that
  const depth = (L, rx, sys) => sys && sys.pair ? 2 + stages(sys.pair) : sys ? sys.layers.length + 1 + depth(put(L, opened(sys))) : L.reduce((n, l) => n + (l.k == 'b' ? 2 : 1), rx ? 1 : 0);
  function value(L, x, y) {
    let v = x;
    for (const l of L) v = l.k == 'a' ? v + l.v : l.k == 'y' ? v + l.v * y : l.k == 'b' ? v * total(l.v) : l.k == 'd' ? v / l.v : l.k == 'r' ? 1 / v : v * l.v;
    return snap(v);
  }
  // fractions are kept as plain numbers: what should be whole is made whole again, and ratio() reads one as [4, 3]
  function snap(v) { const n = Math.round(v); return Math.abs(v - n) < 1e-9 ? n + 0 : v; }
  function ratio(v) { for (let d = 1; d <= KMAX; d++) if (Math.abs(v * d - Math.round(v * d)) < 1e-7) return [Math.round(v * d), d]; return null; }
  const num = v => Number.isInteger(v) ? '' + v : (ratio(v) || [v, 1]).join('/');
  // brackets the notation needs: a product or a quotient standing right over a sum
  function nest(L) {
    let n = 0;
    for (let i = 1; i < L.length; i++) if (L[i].k != 'a' && L[i].k != 'y' && sumlike(L[i - 1])) n++;
    return n;
  }
  // plain text, for logs and tests: 2·(x + 3) − 5
  function text(L, x) {
    let s = x == null ? 'x' : '' + x, sum = false;
    for (const l of L) {
      if (l.k == 'b') { s = l.v.map((c, i) => (i ? c < 0 ? ' − ' : ' + ' : '') + (Math.abs(c) == 1 ? '' : Math.abs(c) + '·') + s).join(''); sum = true; }
      else if (l.k == 'y') { s += (l.v < 0 ? ' − ' : ' + ') + (Math.abs(l.v) == 1 ? '' : Math.abs(l.v) + '·') + 'y'; sum = true; }
      else if (l.k == 'r') { s = '1 / ' + (/ /.test(s) || s[0] == '−' || /·/.test(s) ? '(' + s + ')' : s); sum = false; }
      else if (l.k == 'm' && L[L.indexOf(l) - 1] && L[L.indexOf(l) - 1].k == 'r') s = l.v + s.slice(1);
      else if (l.k == 'n') { s = '−' + (sum ? '(' + s + ')' : s); sum = false; }
      else if (l.k == 'a' && l.v > 0 && s[0] == '−') { s = l.v + ' − ' + s.slice(1); sum = true; }      // 5 − x, not −x + 5
      else if (l.k == 'a') { s += (l.v < 0 ? ' − ' : ' + ') + Math.abs(l.v); sum = true; }
      else { if (sum || /\//.test(s) && l.k == 'd') s = '(' + s + ')'; s = l.k == 'm' ? l.v + '·' + s : s + ' / ' + l.v; sum = false; }
    }
    return s;
  }
  const right = (rhs, rx) => !rx ? num(rhs) : rx < 0 && rhs > 0 ? rhs + ' − ' + right(0, -rx) : (rx == 1 ? 'x' : rx == -1 ? '−x' : rx + '·x') + (!rhs ? '' : rhs < 0 ? ' − ' : ' + ') + (rhs ? Math.abs(rhs) : '');
  // a whole task or state: with a system, "y + 3 = 8, 2·x + y = 11"
  const lineText = l => {
    const one = (a, b, c, n) => [[a, 'x'], [b, 'y'], [c, 'z'], [n, '']].filter(t => t[0]).map(([v, z], i) => (v < 0 ? i ? ' − ' : '−' : i ? ' + ' : '') + (z ? (Math.abs(v) == 1 ? '' : Math.abs(v) + '·') + z : Math.abs(v))).join('') || '0';
    let left = one(l.a, l.b, l.c, l.n), sum = / /.test(left);
    for (const q of l.w || []) { if (q.k == 'a') { left += (q.v < 0 ? ' − ' : ' + ') + Math.abs(q.v); sum = true; } else { if (sum) left = '(' + left + ')'; left = q.k == 'n' ? '−' + left : q.k == 'm' ? q.v + '·' + left : left + ' / ' + q.v; sum = false; } }
    return left + ' = ' + one(l.ra, l.rb, l.rc, l.r);
  };
  const say = t => t.sys && t.sys.pair ? t.sys.pair.map(lineText).join(', ') : (t.sys ? text(t.sys.layers).replace('x', 'y') + ' = ' + right(t.sys.rhs, t.sys.rx) + ', ' : '') + text(t.layers) + ' = ' + right(t.rhs, t.rx);
  const opText = o => o.k == 's' ? (o.v < 0 ? '−' : '+') + (o.from != null ? o.from + 1 : o.on ? '↑' : '↓') : o.k == 'x' && o.z ? '→' + o.z : o.k == 'y' ? 'y' : o.k == 'x' ? (o.v ? '−' + (o.v == 1 ? '' : o.v) + 'x' : 'x + x') : o.k == 'n' ? '×(−1)' : o.k == 'r' ? '1/a' : o.k == 'a' ? (o.v < 0 ? '−' : '+') + Math.abs(o.v) : (o.k == 'm' ? '×' : '÷') + o.v;

  // neighbours of one family fold into one layer
  function tidy(L) {
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i];
      if (a.k != b.k || a.k == 'b' || a.k == 'y') continue;
      if (a.k == 'n' || a.k == 'r') { L.splice(i - 1, 2); i = Math.max(0, i - 2); continue; }
      a.v = a.k == 'a' ? a.v + b.v : a.v * b.v;
      L.splice(i, 1);
      if (a.k == 'a' && a.v == 0) { L.splice(i - 1, 1); i--; }
      i = Math.max(0, i - 1);
    }
    return L;
  }

  // ---- one move, done to both sides ----
  // st: { layers, rhs, rx, sys }. Returns { ok: false, why } with why 'frac' (the right side does not divide), 'big',
  // 'neg', 'deep'; or { ok: true, layers, rhs, rx, sys, was, fx } where fx is 'cancel', 'merge', 'share', 'flip' or 'wrap'.
  function apply(st, op, c) {
    const sys = st.sys; if (sys && sys.pair) {
      const r = pairMove(sys.pair, op, c); return r.ok && r.sys && !can(r.sys.pair, c) ? { ok: false, why: 'big' } : r;      // a move after which the dial could not finish (11·x = 55 with no ÷11) is not made
    }
    if (op.k == 'y') return ready(sys) ? { ok: true, layers: put(st.layers, sys), rhs: st.rhs, rx: st.rx || 0, sys: null, was: st.rhs, fx: 'put' } : { ok: false, why: 'deep' };
    if (op.on) {      // what is told by x may be short of a number: y = x − 2
      if (!sys || ready(sys)) return { ok: false, why: 'deep' };
      const r = one(sys, op, sys.rx ? Object.assign({}, c, { neg: true }) : c);
      return r.ok ? { ok: true, layers: st.layers, rhs: st.rhs, rx: st.rx || 0, sys: { layers: r.layers, rhs: r.rhs, rx: r.rx }, was: r.was, fx: r.fx } : r;
    }
    const r = one(st, op, c); if (r.ok) r.sys = sys || null;
    return r;
  }
  // what y is goes to where y stands. With x in it, the x of both join in a bunch and the number stands next to them
  function put(L, s) {
    const N = clone(L), at = N.findIndex(l => l.k == 'y'); if (at < 0) return N;
    const c = N[at].v, num = c * s.rhs, low = N[at - 1];
    if (!s.rx) num ? N[at] = { k: 'a', v: num } : N.splice(at, 1);
    else {      // y stands right over x or k·x, see make()
      N.splice(0, at + 1, { k: 'b', v: [low && low.k == 'm' ? low.v : 1, c * s.rx] }); if (num) N.splice(1, 0, { k: 'a', v: num });
    }
    return tidy(N);
  }
  // the second equation as it will be when all its layers are off
  function opened(s) { let { rhs, rx } = s; for (const l of s.layers.slice().reverse()) { rhs = back(l, rhs, true); rx = back(l, rx); } return { layers: [], rhs, rx }; }
  const back = (l, v, sum) => l.k == 'a' ? v - (sum ? l.v : 0) : l.k == 'm' ? v / l.v : l.k == 'd' ? v * l.v : -v;      // one layer undone on a part of the right side
  function one(st, op, c) {
    const on = st.rx || 0; let rhs, rx = on;
    if (op.k == 'x') return locks(st, op, c);
    const q = Number.isInteger(st.rhs) ? null : ratio(st.rhs);      // the right side is a fraction: it is multiplied back to a whole number, sums wait
    if (q && op.k == 'a') return { ok: false, why: 'frac' };
    if (op.k == 'a') rhs = st.rhs + op.v;
    else if (op.k == 'r') { if (on || !c.recip) return { ok: false, why: 'deep' }; if (!st.rhs) return { ok: false, why: 'frac' }; if (Math.abs(st.rhs) > KMAX) return { ok: false, why: 'big' }; rhs = snap(1 / st.rhs); }
    else if (op.k == 'm') { rhs = snap(st.rhs * op.v); rx = on * op.v; }
    else if (op.k == 'n') { rhs = 0 - st.rhs; rx = 0 - on; }
    else { if ((q ? q[0] : st.rhs) % op.v || on % op.v) return { ok: false, why: 'frac' }; rhs = st.rhs / op.v; rx = on / op.v; }
    if (Math.abs(rhs) > c.lim || Math.abs(rx) > KMAX) return { ok: false, why: 'big' };
    if (rhs < 0 && !c.neg) return { ok: false, why: 'neg' };
    const L = clone(st.layers), fx = act(L, op);
    if (L.some(l => Math.abs(l.v) > (l.k == 'a' && c.most || KMAX))) return { ok: false, why: 'big' };
    if (L.length > c.deep && L.length > st.layers.length) return { ok: false, why: 'deep' };
    return { ok: true, layers: L, rhs, rx: rx || 0, was: st.rhs, fx };
  }
  // the moves with locks. Taking locks away needs them to stand free at the left: nothing but a sum over them
  function locks(st, op, c) {
    const L = clone(st.layers), f = L[0], res = { ok: true, rhs: st.rhs, was: st.rhs };
    if (!op.v) {
      if (!f || f.k != 'b') return { ok: false, why: 'deep' };
      const s = total(f.v), N = s == 1 ? [] : s == -1 ? [{ k: 'n', v: -1 }] : [{ k: 'm', v: s }];
      for (const l of L.slice(1)) N.length && N[N.length - 1].k != 'a' && l.k != 'a' ? act(N, l) : N.push(l);      // what stands over the bunch may meet the product at once: (2·x + x) / 3
      return Object.assign(res, { layers: N, rx: st.rx || 0, fx: 'fuse' });
    }
    const flat = L.length < 3 && (!f || f.k == 'm' || f.k == 'b' || f.k == 'a' && L.length == 1) && (!L[1] || L[1].k == 'a');
    if (!st.rx || !flat) return { ok: false, why: 'deep' };
    if (f && f.k == 'b') f.v.push(-op.v);
    else {
      const a = (f && f.k == 'm' ? f.v : 1) - op.v;
      if (a < 1) return { ok: false, why: 'neg' };
      if (f && f.k == 'm') L.shift();
      if (a > 1) L.unshift({ k: 'm', v: a });
    }
    return Object.assign(res, { layers: L, rx: st.rx - op.v, fx: 'takeaway' });
  }
  // the same move on the left side alone: changes L, returns what happened to it
  function act(L, op) {
    const n = L.length, top = L[n - 1], low = L[n - 2], p = op.v;
    if (op.k == 'a') {
      if (top && top.k == 'a') { top.v += p; if (top.v) return 'merge'; L.pop(); return 'cancel'; }
      L.push({ k: 'a', v: p }); return 'wrap';
    }
    if (op.k == 'r') {      // 1/(12 / x) is x / 12: when the lock is under the line already, every factor over it changes sides
      if (top && top.k == 'r') { L.pop(); return 'cancel'; }
      if (top && top.k == 'n') { L.pop(); const fx = act(L, op); L.push(top); return fx; }
      let at = n - 1; while (at >= 0 && (L[at].k == 'm' || L[at].k == 'd')) at--;
      if (at < 0 || L[at].k != 'r') { L.push({ k: 'r', v: 1 }); return 'wrap'; }
      for (const l of L.slice(at + 1)) l.k = l.k == 'm' ? 'd' : 'm';
      L.splice(at, 1); tidy(L); return 'share';
    }
    if (op.k == 'n') {
      if (top && top.k == 'n') { L.pop(); return 'cancel'; }
      if (top && top.k == 'a' && low && low.k == 'n') { top.v = -top.v; L.splice(n - 2, 1); tidy(L); return 'flip'; }      // a difference is turned round: −(5 − x) is x − 5
      if (top && top.k == 'a' && top.v < 0) { top.v = -top.v; L.splice(n - 1, 0, { k: 'n', v: -1 }); return 'flip'; }      // and −(x − 5) is 5 − x
      L.push({ k: 'n', v: -1 }); return 'wrap';
    }
    if (top && top.k == 'n') { L.pop(); const fx = act(L, op); L.push(top); return fx; }      // a sign lets a factor through: −2·x / 2 is −x
    const same = op.k, inv = same == 'm' ? 'd' : 'm';
    if (top && top.k == same) { top.v *= p; return 'merge'; }
    if (top && top.k == inv && top.v % p == 0) { top.v /= p; if (top.v != 1) return 'merge'; L.pop(); return 'cancel'; }
    const at = low && low.k == 'n' ? n - 3 : n - 2, f = L[at];      // the factor under the sum, past a sign: 4 − 2·x
    if (top && top.k == 'a' && f && f.k == inv && f.v % p == 0 && (same == 'm' || top.v % p == 0)) {
      // a common factor goes through the sum: (6·x + 4) / 2 is 3·x + 2, and (x / 2 + 1)·2 is x + 2
      f.v /= p; top.v = same == 'm' ? top.v * p : top.v / p;
      if (f.v == 1) { L.splice(at, 1); tidy(L); }
      return 'share';
    }
    L.push({ k: same, v: p }); return 'wrap';
  }

  // ---- a free system: two or three lines ----
  // a line with all its numbers written out (one from an old save knows nothing of z), its own to be changed
  function whole(l) { const o = { w: l.w ? clone(l.w) : [] }; for (const k of NUMS) o[k] = l[k] || 0; return o; }
  const lefts = l => VARS.filter(z => l[LS[z]]), rights = l => VARS.filter(z => l[RS[z]]), inLine = l => VARS.filter(z => l[LS[z]] || l[RS[z]]);
  // which lock a line says: x = 10 − y, y = 4
  function tells(l) { const z = lefts(l); return z.length == 1 && l[LS[z[0]]] == 1 && !l.n && !l[RS[z[0]]] && !(l.w && l.w.length) ? z[0] : null; }
  // and whether that can go into another line now
  function goes(P, i) { const z = tells(P[i]); return z && P.some((o, j) => j != i && (o[LS[z]] || o[RS[z]])) ? z : null; }
  // the layers round the locks that say nothing any more: a sum right over them is their own number, a factor over a single lock is its own
  function settle(l) {
    while (l.w.length) {
      const f = l.w[0], one = !l.n && lefts(l).length == 1, all = fn => { for (const k of ['a', 'b', 'c', 'n']) l[k] = fn(l[k]) + 0; };
      if (f.k == 'a') l.n += f.v; else if (f.k == 'n') all(v => 0 - v); else if (one && f.k == 'm') all(v => v * f.v); else if (one && f.k == 'd' && ['a', 'b', 'c'].every(k => l[k] % f.v == 0)) all(v => v / f.v); else break;
      l.w.shift();
    }
  }
  // one move. The lines it changes are in to, the first of them is line
  function pairMove(pair, op, c) {
    const P = pair.map(whole), i = +op.on || 0, l = P[i], was = l.r, wrapped = l.w.length > 0, no = why => ({ ok: false, why }), all = f => { for (const k of NUMS) l[k] = f(l[k], k) + 0; }; let fx = 'merge', to = [i];
    if (wrapped && 'amdn'.includes(op.k)) {      // something stands round the locks: the move meets that, as in any expression
      if (op.k == 'd' && l.r % op.v) return no('frac');
      l.r = (op.k == 'a' ? l.r + op.v : op.k == 'm' ? l.r * op.v : op.k == 'd' ? l.r / op.v : -l.r) + 0; fx = act(l.w, op); settle(l); if (l.w.length > 3) return no('deep');
    }
    else if (op.k == 'a') { fx = !l.n ? 'wrap' : l.n + op.v ? 'merge' : 'cancel'; l.n += op.v; l.r += op.v; }
    else if (op.k == 'm') all(v => v * op.v);
    else if (op.k == 'n') { fx = 'flip'; all(v => 0 - v); }
    else if (op.k == 'd') { if (NUMS.some(k => l[k] % op.v)) return no('frac'); fx = 'cancel'; all(v => v / op.v); }
    else if (op.k == 'x') {      // away from here and from there
      const v = l[op.side == 'r' ? RS[op.z] : LS[op.z]]; if (!v || wrapped || op.side != 'r' && lefts(l).length < 2) return no('deep');      // the last locks stay at the left
      l[LS[op.z]] -= v; l[RS[op.z]] -= v; fx = 'takeaway';
    }
    else if (op.k == 's') {      // another line is added to this one, or taken away
      const o = P[fromOf(op, P)]; if (!c.sum || !o || o == l || wrapped || o.w.length) return no('deep'); all((v, k) => v + op.v * o[k]); fx = 'fuse';
    }
    else if (op.k == 'y') {      // what line i says goes into every other line where its lock stands
      const z = goes(P, i); if (!z) return no('deep'); fx = 'put'; to = [];
      P.forEach((o, j) => {
        if (j == i || !o[LS[z]] && !o[RS[z]]) return; to.push(j);
        for (const [side, n] of [[LS, 'n'], [RS, 'r']]) { const k = o[side[z]]; o[side[z]] = 0; for (const w of VARS) if (w != z) o[side[w]] += k * l[RS[w]]; o[n] += k * l.r; }
        settle(o); if (!lefts(o).length && !o.n && !o.w.length) { for (const w of VARS) { o[LS[w]] = o[RS[w]]; o[RS[w]] = 0; } o.n = o.r; o.r = 0; }
      });
    }
    else return no('deep');
    for (const j of to) {
      const t = P[j]; if (!lefts(t).length && !t.w.length) { for (const w of VARS) { t[LS[w]] = t[RS[w]]; t[RS[w]] = 0; } [t.n, t.r] = [t.r, t.n]; }      // no locks at the left: the sides change places
      if (!lefts(t).length) return no('deep');
      if (VARS.some(w => Math.abs(t[LS[w]]) > KMAX || Math.abs(t[RS[w]]) > KMAX) || Math.abs(t.n) > c.lim || Math.abs(t.r) > c.lim || t.w.some(q => q.k != 'a' && Math.abs(q.v) > KMAX || Math.abs(q.v) > c.lim)) return no('big');
    }
    const open = P.find(q => tells(q) == 'x' && !rights(q).length);
    return Object.assign({ ok: true, layers: [], rx: 0, was, fx, line: to[0], to }, open ? { rhs: open.r, sys: null } : { rhs: 0, sys: { pair: P } });
  }
  const fromOf = (op, P) => op.from == null ? P.length == 2 ? 1 - (+op.on || 0) : -1 : op.from;      // the line that is added: with two of them there is no choice

  // Ways through a free system. Every way to begin is tried: which line, which lock, by putting one into the others or by
  // adding lines up, and what is left is a smaller system of the same kind. Each way is a list of moves that do work.
  // first: the first way that is found will do, and the search is a short one: what it does not find is taken as not there
  const planMemo = new Map(), wayMemo = new Map(), canMemo = new Map(), keep = (memo, key, w) => { if (memo.size > 20000) memo.clear(); memo.set(key, w); return w; };
  const keyOf = (pair, c) => pair.map(l => NUMS.map(k => l[k] || 0).join() + (l.w && l.w.length ? l.w.map(q => q.k + q.v).join() : '')).join('|') + '|' + c.segs.length + ',' + c.primes.length + ',' + (c.sum ? 1 : 0);
  function plans(pair, c, first) {
    const key = keyOf(pair, c); if (planMemo.has(key)) return planMemo.get(key);
    const good = v => { const f = factors(Math.abs(v)); return f && f.every(p => c.primes.includes(p)) ? f : null; }, seen = new Map(); let best = null, left = first ? 2000 : 30000;
    // st: { P, n, last }, last being a chain of the moves so far; run() does more of them, and gives null when one is refused
    const run = (st, ops) => { for (const op of ops) { if (!st || st.open) return st; const r = left-- > 0 && st.n + 1 < (best ? best.length : 1e9) && pairMove(st.P, op, c); st = r && r.ok ? { P: r.sys ? r.sys.pair : null, n: st.n + 1, op, last: st, open: !r.sys } : null; } return st; };
    const done = st => { if (!st || !st.open) return false; if (!best || st.n < best.length) { best = []; for (let s = st; s.last; s = s.last) best.unshift(s.op); } return true; };
    const bare = (st, i) => st.P[i].w && st.P[i].w.length ? run(st, solve(st.P[i].w, c).map(o => Object.assign(o, { on: i }))) : st;
    const alone = (st, i, z, early) => {      // z by itself at the left of line i. early: its number goes before the plain one does
      const line = () => st.P[i], go = ops => { st = run(st, ops.map(o => Object.assign(o, { on: i }))); return st && !st.open; };
      const share = () => { const k = line()[LS[z]]; if (!k || k < 0 && !go([{ k: 'n', v: -1 }])) return false; const f = good(k); if (!f) return st = null; return go(f.map(v => ({ k: 'd', v }))); };
      st = bare(st, i); if (!st || st.open) return st;
      if (line()[RS[z]] && !go([{ k: 'x', z, side: 'r' }])) return st;
      for (const w of lefts(line())) if (w != z && !go([{ k: 'x', z: w, side: 'l' }])) return st;
      if (!line()[LS[z]]) return null;
      if (early && !share()) return st;
      if (line().n && !go(addPath(-line().n, c.segs).map(v => ({ k: 'a', v })))) return st;
      if (line()[LS[z]] != 1) share(); return st;
    };
    const both = (st, i, z) => Math.abs(st.P[i][LS[z]] - st.P[i][RS[z]]) == 1 || !st.P[i].n && !(st.P[i].w && st.P[i].w.length) ? [false] : [false, true];
    // rest: the lines that have not been used up yet
    function go(st, rest) {
      if (!st || done(st) || first && best || left < 0) return;
      const key = st.P.length > 2 && keyOf(st.P, c) + rest; if (key) { if (seen.get(key) <= st.n) return; seen.set(key, st.n); }
      const told = i => tells(st.P[i]) && !rights(st.P[i]).length;
      const single = st.P.map((l, i) => i).filter(i => inLine(st.P[i]).length == 1 && !(told(i) && !goes(st.P, i))), mine = single.find(i => inLine(st.P[i])[0] == 'x');
      if (mine != null) { for (const e of both(st, mine, 'x')) go(alone(st, mine, 'x', e), rest); if (first && best) return; }
      for (const i of single) if (i != mine) { const z = inLine(st.P[i])[0]; for (const e of both(st, i, z)) { const q = alone(st, i, z, e); if (!q) continue; if (c.sum && !q.open) for (const j of rest) if (j != i) go(sum(q, j, i, z), rest); go(run(q, [{ k: 'y', on: i }]), rest.filter(j => j != i)); } }      // found, and put where it stands, or added
      if (single.length && (mine != null || st.P.length > 2)) return;
      if (rest.length < 2) return;
      for (const i of rest) for (const z of inLine(st.P[i])) if (rest.some(j => j != i && inLine(st.P[j]).includes(z))) for (const e of both(st, i, z)) { const q = alone(st, i, z, e); if (q) go(q.open ? q : run(q, [{ k: 'y', on: i }]), rest.filter(j => j != i)); }
      if (c.sum) for (const i of rest) for (const j of rest) if (i != j) for (const z of VARS) go(sum(st, i, j, z), rest);
    }
    function sum(st, i, j, z) {      // z goes away from line i when line j is added to it
      for (const k of [i, j]) { st = bare(st, k); if (!st || st.open) return st; for (const w of rights(st.P[k])) if (!(st = run(st, [{ k: 'x', z: w, side: 'r', on: k }])) || st.open) return st; }
      const p = st.P[j][LS[z]], q = st.P[i][LS[z]]; if (!p || !q) return null;
      if (lefts(st.P[j]).some(w => w != z && !st.P[i][LS[w]]) && st.P.length > 2) return null;      // another lock would come in for the one that goes
      const g = gcd(p, q), A = good(q / g), B = good(p / g); if (!A || !B) return null;
      return run(st, A.map(v => ({ k: 'm', v, on: j })).concat(B.map(v => ({ k: 'm', v, on: i })), Object.assign({ k: 's', v: p * q > 0 ? -1 : 1, on: i }, st.P.length > 2 ? { from: j } : {})));
    }
    const all = pair.map((l, i) => i), st = { P: pair.map(whole), n: 0 }; all.sort((i, j) => inLine(pair[i]).length - inLine(pair[j]).length); go(st, all);
    return first ? best : keep(planMemo, key, best);
  }
  // whether there is any way on: asked of every number on the dial, so it has to be quick
  function can(pair, c) { const key = keyOf(pair, c); return !!(wayMemo.get(key) || quick(pair, c, key)); }
  function quick(pair, c, key) { return canMemo.has(key) ? canMemo.get(key) : keep(canMemo, key, plans(pair, c, true)); }
  // The shortest one: from every place on the way it is asked again if there is a shorter one from there. What is left of a
  // way is known at the places it goes through, so a player who follows it never hears that it has become longer
  function ways(pair, c) {
    const key = keyOf(pair, c); if (wayMemo.has(key)) return wayMemo.get(key);
    let best = plans(pair, c) || quick(pair, c, key), P = pair; if (!best) return null;
    const note = (k, w) => { const was = wayMemo.get(k); return was && was.length <= w.length ? was : keep(wayMemo, k, w); }; note(key, best);
    for (let j = 0; j < best.length - 1; j++) {
      const r = pairMove(P, best[j], c); if (!r.ok || !r.sys) break; P = r.sys.pair;
      const w = ways(P, c); if (w && w.length < best.length - j - 1) best = best.slice(0, j + 1).concat(w);
    }
    best = note(key, best); P = pair;
    for (let j = 0; j < best.length - 1; j++) { const r = pairMove(P, best[j], c); if (!r.ok || !r.sys) break; P = r.sys.pair; note(keyOf(P, c), best.slice(j + 1)); }
    return best;
  }
  const WIDE = { segs: [1, 2, 4, 8, 16], primes: PRIMES, sum: 1, lim: 999 };
  // how many thoughts it takes: moves of one kind in one line are one
  function stages(pair) { const w = ways(pair, WIDE) || []; return w.reduce((n, o, i) => n + (!i || o.k != w[i - 1].k || o.on != w[i - 1].on || 'xys'.includes(o.k) ? 1 : 0), 0); }

  // the moves that open the expression from the outside in, one layer after another
  function solve(L, c, rx, sys) {
    if (sys && sys.pair) return (ways(sys.pair, c) || []).map(o => Object.assign({}, o));
    if (sys) return solve(sys.layers, c).map(o => Object.assign(o, { on: 1 })).concat({ k: 'y' }, solve(put(L, opened(sys)), c));
    const out = rx ? [{ k: 'x', v: rx }] : [];
    if (rx) L = locks({ layers: L, rhs: 0, rx }, out[0], c).layers || L;
    for (let i = L.length - 1; i >= 0; i--) {
      let l = L[i];
      if (l.k == 'b') { out.push({ k: 'x', v: 0 }); if (total(l.v) == 1) continue; l = { k: 'm', v: total(l.v) }; }
      if (l.k == 'a') for (const m of addPath(-l.v, c.segs)) out.push({ k: 'a', v: m });
      else if (l.k == 'n') out.push({ k: 'n', v: -1 });
      else if (l.k == 'r') out.push({ k: 'r', v: 1 });
      else if (l.k == 'm' && i && L[i - 1].k == 'r') { out.push({ k: 'r', v: 1 }); for (const p of factors(l.v).reverse()) out.push({ k: 'm', v: p }); i--; }
      else for (const p of factors(l.v) || []) out.push({ k: l.k == 'm' ? 'd' : 'm', v: p });
    }
    return out;
  }
  const cost = (l, c) => l.k == 'a' ? addCost(Math.abs(l.v), c.segs) : l.k == 'n' || l.k == 'r' ? 1 : l.k == 'm' || l.k == 'd' ? (factors(l.v) || []).length : 0;      // the moves one layer takes
  const par = (L, c, rx, sys) => solve(L, c, rx, sys).length;

  // ---- how hard a task is made ----
  // Three knobs besides the round itself: how many moves a layer takes, how large the numbers are, how many layers of the
  // round's own range. The heat, a number from 0 up, turns them one at a time along this ladder; a rung that would
  // change nothing in a round is left out of it. The heat belongs to the player and moves after every lock (feel, below).
  const RUNGS = ['acts', 'size', 'layers', 'acts', 'size', 'acts'];
  function ladder(level) { const c = cfg(level); let n = 1; return RUNGS.filter(k => k == 'layers' ? c.d[1] > c.d[0] : k == 'size' || ++n <= c.acts); }
  function knobs(level, heat) {
    const on = ladder(level).slice(0, Math.max(0, Math.floor(heat))), n = k => on.filter(v => v == k).length;
    return { acts: 1 + n('acts'), size: n('size') / 2, layers: n('layers') };
  }
  const prodMemo = {};
  function products(primes, k) {      // every product of k of the primes that a layer may carry, least first
    const key = primes.join() + ':' + k;
    return prodMemo[key] || (prodMemo[key] = k == 1 ? primes.slice() : [...new Set(products(primes, k - 1).flatMap(v => primes.map(p => v * p)))].filter(v => v <= KMAX).sort((a, b) => a - b));
  }
  const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);

  // ---- a new task ----
  // rnd: a function like Math.random. heat: how the knobs stand, all the way up when it is left out. In every task at
  // least one layer takes as many moves as the knob says, the others up to as many (in long tasks half as many). Returns { layers, x, rhs, rx, par },
  // and { sys, y } with them in a system.
  function make(level, rnd, heat) {
    const c = cfg(level), R = rnd || Math.random, k = knobs(level, heat == null ? 99 : heat), all = ladder(level).length, q = heat == null ? 1 : Math.min(1, Math.floor(heat) / all);
    const w = .55 + .45 * k.size, top = c.segs[c.segs.length - 1], most = c.d[1] + 7;
    c.x = [c.x[0] < 0 ? -Math.ceil(-c.x[0] * w) : c.x[0], Math.ceil(c.x[1] * w)]; c.cap = Math.ceil(c.cap * w); if (!k.layers && c.d[1] > c.d[0]) c.d = [c.d[0], c.d[0]]; else c.d = [c.d[1], c.d[1]];
    const onDial = n => (factors(n) || [0]).every(p => c.primes.includes(p));
    const ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
    const sumsBy = [], timesBy = [];      // the sums and the factors of this level by the moves they take
    for (let n = 1; n <= Math.ceil(top * (k.acts > 2 ? 2.7 : 2) * (.6 + .4 * k.size)) || n <= 2; n++) { const a = addCost(n, c.segs); if (a <= k.acts) (sumsBy[a] = sumsBy[a] || []).push(n); }
    for (let a = 1; a <= k.acts && c.primes.length; a++) timesBy[a] = a == 1 ? c.primes : products(c.primes, a).filter((v, i) => i < 2 || v <= 16 + 32 * k.size);
    // something is put round the locks of some lines: 2·(x + y), (x + y) / 3, 2·(x + y) + 5
    const boxed = (P, at) => {
      for (const l of P.filter(l => lefts(l).length > 1).sort(() => R() - .5).slice(0, c.box)) {
        const v = lineAt(l, at).r, p = pick(c.primes.slice(0, 2)), w = R() < .4 && v % p == 0 && v > p ? [{ k: 'd', v: p }] : [{ k: 'm', v: p }];
        if (c.round > 1 && R() < .7) w.push({ k: 'a', v: sum() * (R() < .5 ? -1 : 1) });
        if (l.n) return false; l.w = w; l.r = value(w, v); if (l.r <= 0 || l.r % 1) return false;
      }
      return true;
    };
    const sums = sumsBy.flat(), easy = c.d[0] > 3 ? Math.ceil(k.acts / 2) : k.acts, some = () => R() < (c.d[0] > 3 ? .35 : .7) ? k.acts : ri(1, easy), sum = () => pick(sumsBy[some()] || sums);
    if (c.bare) for (let tries = 0; tries < 400; tries++) {
      const x = ri(c.x[0], c.x[1]), both = c.kinds == 'both', a = pick(q < .35 ? [2, 3] : [2, 3, 4, 5]), rx = both ? ri(Math.max(1, a - 3), a - 1) : 0, n = both ? (a - rx) * x : 0, b = pick(q < .35 ? [[1, 1], [2, 1], [1, 1, 1]] : [[2, 1], [1, 1, 1], [3, 2], [1, 3, 1], [4, 1]]);
      if (both && (!onDial(a - rx) || addCost(n, c.segs) > 2)) continue;
      const L = [both ? { k: 'm', v: a } : { k: 'b', v: b }]; return { layers: L, x, rhs: value(L, x) - rx * x, rx, par: par(L, c, rx) };
    }
    if (c.kinds == 'bunch' || c.kinds == 'both') for (let tries = 0; tries < 400; tries++) {
      const x = ri(c.x[0], c.x[1]), n = sum() * (R() < .4 ? -1 : 1), wide = c.kinds == 'both' && (c.wide || q > .6 && R() < .5);
      const bunch = pick(c.less ? q < .35 ? [[3, -1], [2, -1], [4, -2]] : [[5, -2], [4, -1], [6, -2], [7, -2], [3, 2, -1], [6, -1, -2]] : q < .35 ? [[1, 1], [1, 1, 1], [2, 1]] : [[1, 1, 1], [2, 1], [3, -1], [1, 3], [4, -1], [3, 2], [2, 1, 2], [6, -2]]), a = c.kinds == 'both' ? pick(q < .35 ? [2, 3, 4] : [3, 4, 5, 6, 7]) : 0;
      const rx = a ? ri(1, a - (wide ? 2 : 1)) : 0, L = [wide ? { k: 'b', v: [a - 1, 1] } : a ? { k: 'm', v: a } : { k: 'b', v: bunch }, { k: 'a', v: n }];
      if (!a && c.d[1] > 2 && q > .5 && R() < .5) L.push({ k: 'm', v: pick([2, 3]) });      // brackets round it all
      const v = value(L, x), rhs = v - rx * x, left = value(L.slice(0, 2), x);
      if (wide && rx >= a - 1 || a && !onDial(a - rx) || left <= 0 || rhs <= 0 || v > c.cap || addCost(n, c.segs) < k.acts) continue;
      return { layers: L, x, rhs, rx, par: par(L, c, rx) };
    }
    // Two locks. Every task opens the one way: the second equation down to y, y into the first, and the first. The first
    // always has a single y right over x or k·x, unless y is a plain number; then there may be two or three of them
    if (c.kinds == 'sys' || c.kinds == 'put') for (let tries = 0; tries < 400; tries++) {
      const told = c.kinds == 'put', x = ri(c.x[0], c.x[1]), a = pick(q < .35 ? [1, 1, 2] : [1, 2, 3, 4]), n = sum() * (R() < .4 ? -1 : 1);
      const kx = told ? pick(q < .35 ? [1, 1, 2] : [1, 2, 3]) : 0, m = told && (kx > 1 ? R() < .5 : 1) ? sum() * (R() < .4 ? -1 : 1) : 0, y = told ? kx * x + m : ri(c.x[0], c.x[1]);
      const many = c.many || !told && q > .6 && R() < .5 ? pick([2, 3]) : 1, L = [{ k: 'y', v: many }], Y = [], p = pick([2, 3]);
      if (a > 1) L.unshift({ k: 'm', v: a });
      if (c.wrap) L.push({ k: 'm', v: p });      // the red one stands inside the brackets
      if (q > .5 && R() < .4) L.push({ k: 'a', v: sum() * (R() < .5 ? -1 : 1) });
      if (!told) R() < .35 ? Y.push({ k: 'm', v: p }) : Y.push({ k: 'a', v: n }); else if (q > .5 && R() < .6) Y.push({ k: 'a', v: n });
      if (!told && q > .6 && R() < .4 && Y[0].k == 'm') Y.push({ k: 'a', v: n });
      const t = task(L, x, 0, { layers: Y, y, rx: kx }), F = put(L, opened(t.sys));
      if (y <= 0 || y == x || t.rhs <= 0 || t.rhs > c.cap || !told && t.sys.rhs <= 0 || !F.length || F.some(l => l.k == 'a' && !sums.includes(Math.abs(l.v))) || told && !onDial(a + many * kx)) continue;
      if (t.layers.concat(Y, F).every(l => l.k != 'a' || addCost(Math.abs(l.v), c.segs) < k.acts)) continue;
      return Object.assign(t, { par: par(L, c, 0, t.sys) });
    }
    // two open equations. The way through is counted, not planned: a task is taken when its shortest way is as long as the heat asks for
    if (c.kinds == 'pair') for (let tries = 0; tries < 3000; tries++) {
      const x = ri(c.x[0], c.x[1]), y = ri(c.x[0], c.x[1]), far = Math.max(2, Math.ceil(c.co.length * (.4 + .6 * k.size))), co = () => pick(c.co.slice(0, far)), P = [], sg = () => R() < .5 ? -1 : 1;
      if (c.sum) {      // one lock goes away when the lines are added; for sum 2 after one of them is multiplied
        const z = R() < .5, m = c.sum > 1 ? pick(k.acts > 1 && R() < .4 ? [[2, 3], [3, 2]] : [[1, 2], [2, 1], [1, 3], [3, 1]]) : [1, 1], g = c.sum > 1 ? pick([1, 2]) : co(), s = sg(), u = [co(), co()];
        const p = [g * m[0], s * g * m[1]]; for (const i of [0, 1]) P.push(z ? lineOf(u[i], p[i], 0, x, y) : lineOf(Math.abs(p[i]), s < 0 && i ? -u[i] : u[i], 0, x, y));
        if (c.sum > 1 && P.some(l => Math.abs(l.a) == 1 || Math.abs(l.b) == 1)) continue;
      } else { const lone = R() < .5; P.push(lineOf(co(), co(), 0, x, y), lone ? lineOf(1, sg() * co(), 0, x, y) : lineOf(co(), sg(), 0, x, y)); }
      if (c.free && k.acts > 1) { const i = R() < .5 ? 0 : 1, n = sum() * sg(); P[i] = lineOf(P[i].a, P[i].b, n, x, y); }
      if (c.box && !boxed(P, { x, y })) continue;
      if (c.twin && Math.abs(P[0].a) != Math.abs(P[1].a) && Math.abs(P[0].b) != Math.abs(P[1].b)) continue;      // one lock stands in both lines alike
      if (R() < .5) P.reverse();
      const [e, f] = P; if (x == y || P.some(l => l.r <= 0 || l.r > c.cap || tells(l)) || e.a * f.b == f.a * e.b) continue;
      const t = twin(x, y, P), way = ways(P, c); if (!way || way.length < 2 + k.acts || way.length > 4 + 2 * k.acts + (c.box ? 2 * c.round : 0)) continue;
      return Object.assign(t, { par: way.length });
    }
    // and three of them, with three locks
    if (c.kinds == 'trio') for (let tries = 0; tries < 3000; tries++) {
      const at = { x: ri(c.x[0], c.x[1]), y: ri(c.x[0], c.x[1]), z: ri(c.x[0], c.x[1]) }, far = Math.max(2, Math.ceil(c.co.length * (.4 + .6 * k.size))), co = () => pick(c.co.slice(0, far)), sg = () => R() < .4 ? -1 : 1, one = q > .4 ? co : () => 1;
      const C = c.shape == 'steps' ? [[0, 0, pick([1, 2, 3])], [0, 1, sg() * co()], [1, one(), sg() * one()]] : c.shape == 'full' ? [[1, 1, 1], [1, sg() * co(), 0], [0, 1, sg() * one()]]
        : c.shape == 'ring' ? [[1, sg() * one(), 0], [0, 1, sg() * co()], [co(), 0, 1]] : [[one(), 1, one()], [one(), sg() * co(), sg() * one()], [co(), sg() * one(), sg() * co()]];
      if (c.shape == 'steps') { if (C[0][2] == 1) C[0].push(sum() * sg()); } else if (R() < .5) for (const l of C) [l[1], l[2]] = [l[2], l[1]];      // y and z change places
      const P = C.map(([a, b, c, n]) => lineAt({ a, b, c, n: n || 0 }, at)); if (c.box && !boxed(P, at)) continue;
      for (let i = 2; i > 0; i--) { const j = ri(0, i); [P[i], P[j]] = [P[j], P[i]]; }
      const [e, f, g] = C, det = e[0] * (f[1] * g[2] - f[2] * g[1]) - e[1] * (f[0] * g[2] - f[2] * g[0]) + e[2] * (f[0] * g[1] - f[1] * g[0]);
      if (!det || new Set(Object.values(at)).size < 3 || P.some(l => l.r <= 0 || l.r > c.cap || tells(l))) continue;
      const way = can(P, c) && ways(P, c); if (!way || way.length < (c.shape == 'all' && k.size < .5 ? 2 : 3 + k.acts) || way.length > 6 + 2 * k.acts + (c.box ? 2 * c.round : 0)) continue;
      return Object.assign(twin(at.x, at.y, P, at.z), { par: way.length });
    }
    // the lock divides a number: 12 / x, then 12 / (x + 1) or 12 / x + 5
    if (c.kinds == 'over') for (let tries = 0; tries < 2000; tries++) {
      const x = ri(c.x[0], c.x[1]), n = sum() * (R() < .4 ? -1 : 1), n2 = sum() * (R() < .3 ? -1 : 1), inside = c.in != null ? c.in : c.d[0] > 3 || c.d[0] > 2 && R() < .5, outside = c.d[0] > (inside ? 3 : 2), y = inside ? x + n : x;
      const N = pick(timesBy[k.acts].filter(v => y > 0 && v % y == 0)); if (!N || k.acts > 1 && (y == 1 || y == N)) continue;
      const L = [{ k: 'r', v: 1 }, { k: 'm', v: N }]; if (inside) L.unshift({ k: 'a', v: n }); if (outside) L.push({ k: 'a', v: n2 });
      const v = value(L, x); if (v > 0 && v <= c.cap) return { layers: L, x, rhs: v, rx: 0, par: par(L, c) };
    }
    // the lock is what is taken away, and the dial does no products: 12 − x
    if (c.kinds == 'take') for (let tries = 0; tries < 400; tries++) {
      const x = ri(c.x[0], c.x[1]), n = sum(); if (n <= x || n > c.cap || addCost(n, c.segs) < k.acts) continue;
      const L = [{ k: 'n', v: -1 }, { k: 'a', v: n }]; return { layers: L, x, rhs: n - x, rx: 0, par: par(L, c) };
    }
    for (let tries = 0; tries < 2000; tries++) {
      const depth = c.d[0], L = [];
      let x = ri(c.x[0], c.x[1]), v = x, ok = x != 0;
      for (let i = 0; i < depth && ok; i++) {
        const prev = L[i - 1];
        let kinds = c.kinds == 'a' ? ['a'] : c.kinds == 'md' ? ['m', 'd'] : c.kinds == 'd' ? ['d'] : c.kinds == 'mix' ? [i ? prev.k == 'm' ? 'd' : 'm' : R() < .7 ? 'm' : 'd'] : c.kinds == 'flat' ? (i ? ['a'] : ['m', 'd'])
          : !prev ? ['a', 'm', 'd'] : prev.k == 'a' ? ['m', 'd'] : c.as >= 6 && R() < .2 ? [prev.k == 'm' ? 'd' : 'm'] : ['a'];
        let kind = pick(kinds); const fit = f => { for (let a = some(); a > 0; a--) { const ps = timesBy[a].filter(p => (!prev || prev.k == 'a' || gcd(prev.v, p) == 1) && f(p)); if (ps.length) return pick(ps); } };      // as many moves as wished, or the most there can be
        if (kind == 'd') {
          const p = fit(p => i ? v % p == 0 : Math.abs(x * p) <= Math.max(c.x[1] * 3, 36));
          if (!p && c.kinds == 'mix') { ok = false; break; }
          if (!p) kind = kinds.includes('m') ? 'm' : 'a';
          else { if (!i) { x *= p; v = x; } v /= p; L.push({ k: 'd', v: p }); continue; }
        }
        if (kind == 'm') {
          const p = fit(p => Math.abs(v * p) <= c.cap);
          if (!p) { ok = false; break; }
          v *= p; L.push({ k: 'm', v: p }); continue;
        }
        if (prev && prev.k == 'a') { ok = false; break; }
        if (c.flip && i + 1 < depth && !L.some(l => l.k == 'n') && R() < .4) {      // the lock is what is taken away: 5 − x
          const over = sums.filter(n => n > v);
          if (over.length) { const n = pick(over); L.push({ k: 'n', v: -1 }, { k: 'a', v: n }); v = n - v; i++; continue; }
        }
        if (c.recip && i + 1 < depth && !L.some(l => l.k == 'r') && R() < .6) {      // or what divides: 12 / x
          const w = v, N = fit(p => p != Math.abs(w) && Math.abs(w) > 1 && p % w == 0);
          if (N) { L.push({ k: 'r', v: 1 }, { k: 'm', v: N }); v = N / w; i++; continue; }
        }
        const n = sum() * (R() < .5 ? -1 : 1);
        v += n; L.push({ k: 'a', v: n });
        if (v == 0 || v < 0 && !c.minus || c.below && x > 0 && v > 0) ok = false;
      }
      if (!ok || L.length != depth || Math.abs(v) > c.cap || v == 0 || v < 0 && !c.minus || nest(L) < Math.min(c.nest, depth - 1)) continue;
      const n = par(L, c); if (n > most || !L.some(l => cost(l, c) == k.acts)) continue;
      if (L.some(l => l.k == 'r')) { let st = { layers: L, rhs: v, rx: 0 }; for (const op of solve(L, c)) if (!(st = apply(st, op, c)).ok) break; if (!st.ok) continue; }      // a number too large to be turned over on the way
      return { layers: L, x, rhs: v, rx: 0, par: n };
    }
    return { layers: [{ k: 'a', v: 1 }], x: 2, rhs: 3, rx: 0, par: 1 };      // never reached in practice (see tools/mathtest.mjs)
  }

  // ---- time ----
  // The clock is generous and is told in minutes: three times what this player usually needs for a task of this
  // length, never under one minute and never over three. pace is the player's own seconds per move (below); a
  // newcomer has none yet and gets two minutes.
  function clock(par, pace) { return pace ? Math.max(60, Math.min(180, Math.round(par * pace * 3 / 10) * 10)) : 120; }
  // The pace follows the player quickly when they get faster and slowly when they get slower, so "slower than
  // usual" keeps its meaning for a while after the tasks have grown harder.
  function paceOf(old, spm) { spm = Math.max(1.5, Math.min(40, spm)); return old ? old + (spm - old) * (spm < old ? .3 : .08) : spm; }

  // ---- how the game follows the player ----
  // skill is a number 0 .. MAXL + .99; its whole part is the level (a round on the map), the rest is how far the
  // player is through it. The round is what the player chose, so a slow answer or time running out never moves them out of it.
  function grade(par, moves, spm, pace, hinted) {
    const eco = Math.min(1, par / Math.max(1, moves)), usual = Math.max(5, (pace || 10) * 1.3);
    const slow = Math.max(0, Math.min(1, (spm - usual) / (usual * 1.2)));
    return { stars: hinted ? 1 : eco == 1 && !slow ? 3 : eco >= .6 && slow < 1 ? 2 : 1, slow };
  }
  // How the last lock went, -1 .. 1, and that is how far the heat goes up or down: so every lock is made after the one
  // before it, and a knob never turns by more than one rung. It rises with the speed (measured by the same clock for
  // everyone, or a quick player would not get further than a slow one), and with a right guess, the more the earlier it was
  // written; it falls with wasted moves, a wrong guess and a clue. Thinking long and then being right early is no
  // slowness. Where the tasks are just hard enough it comes to nothing, and the heat stays.
  const usualTime = (layers, par) => 4 + 4 * layers + 2.5 * par;      // seconds
  function feel({ layers, par, moves, used, hinted, said, right, ahead }) {
    const v = Math.log2(usualTime(layers, par) / Math.max(1, used)), clean = moves <= par && !hinted;
    let f = Math.max(-.4, Math.min(.7, v * (v < 0 ? .35 : .6))) + (clean ? .12 : 0);      // slow and clean is still a way up, or nearly
    if (right && ahead >= .5) f = Math.max(0, f);
    f += right ? .5 * ahead : said ? -.6 : 0;
    f -= Math.min(1, 1.2 * (1 - Math.min(1, par / Math.max(1, moves)))) + (hinted ? .7 : 0);
    return Math.max(-1, Math.min(1, f));
  }
  const EASIER = -1.5;      // the time ran out: the next lock is easier by a rung at least
  // The later rounds do not go back to the plainest numbers: the lowest heat there is a rung or two
  const least = level => { const n = cfg(level).as; return n < 4 ? 0 : n > 7 && n < 11 ? 2 : 1; };
  const heatOf = (heat, f, level) => Math.max(least(level), Math.min(ladder(level).length + .99, (heat || 0) + f));
  // A new round is a new thought, so the numbers step back by a rung, and by two where several locks come in. For one who
  // flies through they stay as they are
  const warm = (heat, f, level) => heatOf(Math.min(heat || 0, ladder(level).length), f < .6 ? cfg(level).as > 10 ? -2 : -1 : 0, level);
  // the way through the round: two locks when everything flies, three or four as a rule, more when it is hard. One is
  // enough when all the knobs of the round are up and it goes as well as it can
  const gainOf = (f, heat, level) => f >= .9 && heat >= ladder(level).length ? 1 : Math.max(.06, .3 + .3 * f);
  const LATE = -.5;
  // One answer in a round. rd: { p, sum, n, best }, p being how far through it the player is. Returns true when that
  // finishes the round: its stars are the average over all its locks (one that opened by itself counts as none), the best try is kept.
  function step(rd, gain, stars) {
    rd.p = Math.max(0, rd.p + gain); rd.sum += stars; rd.n++;
    if (rd.p < 1 - 1e-9) return false;
    rd.best = Math.max(rd.best, Math.max(1, Math.min(3, Math.round(rd.sum / rd.n))));
    rd.p = rd.sum = rd.n = 0;
    return true;
  }

  // ---- the stake ----
  // Every layer of the expression doubles the stack of coins that comes with the lock: 4, 8, 16 … 128. Time costs nothing:
  // thinking is what the coins are for. What costs is moves. Until the guess is written every move takes its part of the
  // stack, so seeing through the whole expression at once pays the most; along the shortest way a layer costs about a
  // half, however many moves it has, and a longer way costs more. After the guess the shortest way is free, and only
  // the moves beyond it cost (detour). So −15 is worth making as −16 +1 rather than −8 −4 −2 −1. Every costly move takes
  // at least one coin, and the last coin stays.
  // A round whose numbers are hard by themselves doubles it once or twice more (rich in LEVELS): worth is all the doublings.
  const stake = layers => 2 * Math.pow(2, Math.max(1, Math.min(7, layers))), worth = (t, c) => Math.min(6, depth(t.layers, t.rx, t.sys)) + (c.rich || 0);
  function pot(layers, par, moves) {      // the stack after so many moves that cost
    const all = stake(layers); let p = all;
    for (let i = 1; i <= moves && p > 1; i++) p = Math.max(1, Math.min(p - 1, Math.round(all * Math.pow(2, -Math.min(7, layers) * i / Math.max(1, par)))));
    return p;
  }
  // ---- what a round costs ----
  // The first round of every topic is free, the others are bought, and in a topic each costs more than the one before. It is counted in the
  // stacks of the round before it: on the road two of them, so one good play of a round pays for the next thought; for
  // the harder rounds beside the road, on the summits and the branch more with every step.
  const tidyUp = v => { const s = v < 50 ? 5 : v < 200 ? 10 : v < 1000 ? 50 : 100; return Math.ceil(v / s) * s; };
  const PRICES = TOPICS.map(t => t.rounds.reduce((a, k, i) => { const w = i && stake(worth(SHOW[t.rounds[i - 1]], LEVELS[t.rounds[i - 1]])); return a.concat(!i ? 0 : ROAD.includes(k) ? tidyUp(Math.max(a[i - 1] + 1, w * 2)) : tidyUp(Math.max(a[i - 1] * 1.2, w * (1.5 + i / 2)))); }, []));
  const price = level => { const t = topicOf(level); return t < 0 ? 0 : PRICES[t][TOPICS[t].rounds.indexOf(level)]; };
  // the moves wasted by the last one: need and now are the shortest ways before it and after it
  const detour = (need, now) => Math.max(0, now - need + 1);
  // A right guess pays exactly the stack, a wrong one or none pays nothing. It also drops a capsule of one of nine tiers,
  // as in NOID itself, every tier rarer than the one below. The tier does not change the coins: it is for the
  // collection. The higher the level, the more the odds lean upwards.
  const ODDS = [50, 26, 12, 6, 3, 1.6, .8, .4, .2];
  const luck = level => .4 + .06 * Math.min(10, cfg(level).as);
  function roll(lk, rnd) {
    const w = ODDS.map((v, k) => v * Math.pow(1 + .45 * lk, k));
    let r = (rnd || Math.random)() * w.reduce((a, b) => a + b), k = 0;
    while ((r -= w[k]) > 0 && k < w.length - 1) k++;
    return k;
  }

  // ---- typing a number: which of the arm's numbers do the digits mean ----
  // Returns { hit: the number the digits spell (or null), more: true when a longer number begins the same way }.
  // "1" on the plus arm with 1 and 16 is { hit: 1, more: true }: only a pause tells them apart.
  function typed(buf, nums) {
    const hit = nums.includes(+buf) && '' + +buf == buf ? +buf : null;
    return { hit, more: nums.some(n => ('' + n).length > buf.length && ('' + n).startsWith(buf)) };
  }

  const api = { PRIMES, LEVELS, TREE, TOPICS, ORDER, topicOf, placeOf, nameOf, ROAD, nextOf, moreOf, prevOf, SHOW, MAXL, LATE, step, cfg, addPath, addCost, factors, clone, value, ratio, num, nest, depth, total, text, right, say, task, copySys, ready, put, opened, opText, tidy, apply, solve, par, make, ladder, knobs, cost, products, clock, paceOf, grade, feel, EASIER, least, heatOf, warm, gainOf, stake, worth, price, pot, detour, tells, goes, fromOf, VARS, LS, RS, lineOf, lineAt, lineText, twin, ways, ODDS, luck, roll, typed };
  if (typeof module == 'object' && module.exports) module.exports = api;
  else root.NoidMath = api;
})(typeof self != 'undefined' ? self : this);
