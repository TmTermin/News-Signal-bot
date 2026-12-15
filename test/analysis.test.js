const test = require("node:test");
const assert = require("node:assert/strict");

const { analyzeEvent, toPairSignals, WATCHED_PAIRS } = require("../lib/analysis");

test("higher CPI than the previous reading is bullish for the currency", () => {
  const result = analyzeEvent({
    event: "CPI",
    currency: "USD",
    actual: "3.7%",
    prev: "3.1%",
  });

  assert.equal(result.currency, "USD");
  assert.equal(result.direction, "bullish");
  assert.equal(result.confidence, 58);
  assert.ok(result.surprise > 0);
});

test("lower CPI than the previous reading is bearish for the currency", () => {
  const result = analyzeEvent({
    event: "Inflation Rate",
    currency: "EUR",
    actual: "2.0%",
    prev: "2.5%",
  });

  assert.equal(result.direction, "bearish");
  assert.ok(result.surprise < 0);
});

test("unemployment is inverse: a higher rate is bearish", () => {
  const worse = analyzeEvent({
    event: "Unemployment Rate",
    currency: "USD",
    actual: "4.2%",
    prev: "4.0%",
  });
  const better = analyzeEvent({
    event: "Unemployment Rate",
    currency: "USD",
    actual: "3.8%",
    prev: "4.0%",
  });

  assert.equal(worse.direction, "bearish");
  assert.equal(better.direction, "bullish");
});

test("values with unit suffixes are parsed as numbers", () => {
  const result = analyzeEvent({
    event: "Non-Farm Payrolls",
    currency: "USD",
    actual: "250K",
    prev: "200K",
  });

  assert.equal(result.direction, "bullish");
  assert.equal(result.confidence, 61);
});

test("a bigger surprise produces a higher confidence score", () => {
  const small = analyzeEvent({
    event: "Interest Rate Decision",
    currency: "USD",
    actual: "5.1%",
    prev: "5.0%",
  });
  const large = analyzeEvent({
    event: "Interest Rate Decision",
    currency: "USD",
    actual: "6.0%",
    prev: "5.0%",
  });

  assert.ok(large.confidence > small.confidence);
});

test("confidence is capped at 95, never presented as a guarantee", () => {
  const result = analyzeEvent({
    event: "Interest Rate Decision",
    currency: "USD",
    actual: "10%",
    prev: "1%",
  });

  assert.equal(result.confidence, 95);
});

test("unknown events return no signal", () => {
  assert.equal(
    analyzeEvent({ event: "Bank Holiday", currency: "USD", actual: "1", prev: "0" }),
    null
  );
});

test("missing or non-numeric values return no signal", () => {
  assert.equal(
    analyzeEvent({ event: "CPI", currency: "USD", actual: null, prev: "3.1%" }),
    null
  );
  assert.equal(
    analyzeEvent({ event: "CPI", currency: "USD", actual: "n/a", prev: "3.1%" }),
    null
  );
  assert.equal(
    analyzeEvent({ event: "CPI", currency: "USD", actual: "3.1%", prev: undefined }),
    null
  );
});

test("an unchanged reading is neutral and returns no signal", () => {
  assert.equal(
    analyzeEvent({ event: "CPI", currency: "USD", actual: "3.1%", prev: "3.1%" }),
    null
  );
});

test("a bullish USD inverts pairs where USD is the quote currency", () => {
  const signals = toPairSignals({ currency: "USD", direction: "bullish", confidence: 70 });
  const byPair = Object.fromEntries(signals.map((s) => [s.pair, s.direction]));

  // Every watched pair involves USD, so every pair gets a signal.
  assert.equal(signals.length, Object.keys(WATCHED_PAIRS).length);
  assert.equal(byPair.XAUUSD, "bearish"); // stronger dollar, cheaper gold
  assert.equal(byPair.EURUSD, "bearish");
  assert.equal(byPair.USDJPY, "bullish"); // USD is the base here
  assert.equal(byPair.USDCAD, "bullish");
  assert.ok(signals.every((s) => s.confidence === 70));
});

test("a bullish EUR only affects EURUSD, in the same direction", () => {
  const signals = toPairSignals({ currency: "EUR", direction: "bullish", confidence: 60 });

  assert.deepEqual(signals, [{ pair: "EURUSD", direction: "bullish", confidence: 60 }]);
});

test("a bullish JPY inverts USDJPY", () => {
  const signals = toPairSignals({ currency: "JPY", direction: "bullish", confidence: 60 });

  assert.deepEqual(signals, [{ pair: "USDJPY", direction: "bearish", confidence: 60 }]);
});
