import assert from "node:assert/strict";
import { test } from "node:test";
import { addressKey, createToken, isPassword, isSchedulerKey, SESSION_DAYS, sessionId } from "./session.ts";

test("only a correctly signed, unexpired token is valid", () => {
  process.env.APP_PASSWORD = "a-long-test-password";
  const { id, token } = createToken();
  assert.equal(sessionId(token), id);
  assert.equal(sessionId(token, Date.now() + (SESSION_DAYS + 1) * 864e5), null);
  const [, expires, signature] = token.split(".");
  assert.equal(sessionId(`${id}.${Number(expires) + 1}.${signature}`), null, "a later date breaks the signature");
  assert.equal(sessionId(`${createToken().id}.${expires}.${signature}`), null, "so does another id");
  for (const bad of [undefined, "", "x", ".", "..", `${id}.${expires}.`, `${expires}.${signature}`]) assert.equal(sessionId(bad), null);
  assert.equal(isPassword("a-long-test-password"), true);
  assert.equal(isPassword("a-long-test-passwor"), false);
  process.env.APP_PASSWORD = "another-long-password";
  assert.equal(sessionId(token), null, "a new password ends old sessions");
  process.env.APP_PASSWORD = "short";
  assert.throws(() => isPassword("short"));
});

test("an address is kept only as a hash, and one home counts once", () => {
  process.env.APP_PASSWORD = "a-long-test-password";
  assert.doesNotMatch(addressKey("203.0.113.7"), /203/);
  assert.notEqual(addressKey("203.0.113.7"), addressKey("203.0.113.8"));
  assert.equal(addressKey("2001:db8:1:2:a::1"), addressKey("2001:db8:1:2:ffff:1:2:3"));
  assert.notEqual(addressKey("2001:db8:1:2::1"), addressKey("2001:db8:1:3::1"));
});

test("the scheduler key is off by default and must match exactly", () => {
  delete process.env.CRON_SECRET;
  assert.equal(isSchedulerKey(undefined), false);
  assert.equal(isSchedulerKey(""), false);
  process.env.CRON_SECRET = "scheduler-key-for-tests";
  assert.equal(isSchedulerKey("scheduler-key-for-tests"), true);
  assert.equal(isSchedulerKey("scheduler-key-for-test"), false);
  process.env.CRON_SECRET = "short";
  assert.equal(isSchedulerKey("short"), false);
});
