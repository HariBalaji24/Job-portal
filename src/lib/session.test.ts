import assert from "node:assert/strict";
import { test } from "node:test";
import { createToken, isPassword, isSchedulerKey, isValidToken, SESSION_DAYS } from "./session.ts";

test("only a correctly signed, unexpired token is valid", () => {
  process.env.APP_PASSWORD = "a-long-test-password";
  const token = createToken();
  assert.equal(isValidToken(token), true);
  assert.equal(isValidToken(token, Date.now() + (SESSION_DAYS + 1) * 864e5), false);
  const [expires, signature] = token.split(".");
  assert.equal(isValidToken(`${Number(expires) + 1}.${signature}`), false);
  for (const bad of [undefined, "", "x", ".", `${expires}.`]) assert.equal(isValidToken(bad), false);
  assert.equal(isPassword("a-long-test-password"), true);
  assert.equal(isPassword("a-long-test-passwor"), false);
  process.env.APP_PASSWORD = "another-long-password";
  assert.equal(isValidToken(token), false, "a new password ends old sessions");
  process.env.APP_PASSWORD = "short";
  assert.throws(() => isPassword("short"));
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
