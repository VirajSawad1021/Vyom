import assert from "node:assert/strict";
import test from "node:test";
import { spoken } from "./spoken.ts";

test("money is said the way people say it", () => assert.equal(spoken("Jackets made Rs. 1,05,000, up from Rs. 900. Jeans fell −4%."), "Jackets made 105000 rupees, up from 900 rupees. Jeans fell minus 4%."));
