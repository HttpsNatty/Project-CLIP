import test from "node:test";
import assert from "node:assert/strict";
import { assignCategory, parseTable, selectedEmails, visibleRows } from "../organizer-core.mjs";

test("parseTable identifies an email column from its header and ignores blank rows", () => {
  const dataset = parseTable("Contatos", [
    ["Nome", "E-mail"],
    ["Ana", "ana@example.com"],
    ["", ""],
    ["Bia", "bia@example.com"],
  ], "contacts");

  assert.equal(dataset.emailColumn, 1);
  assert.equal(dataset.rows.length, 2);
  assert.equal(dataset.rows[0].email, "ana@example.com");
  assert.equal(dataset.rows[0].selected, false);
});

test("parseTable can detect an email column when the header is not explicit", () => {
  const dataset = parseTable("Contatos", [
    ["Nome", "Contato"],
    ["Ana", "ana@example.com"],
  ], "contacts");

  assert.equal(dataset.emailColumn, 1);
  assert.equal(dataset.rows[0].email, "ana@example.com");
});

test("visibleRows filters categories and selectedEmails returns valid selected addresses", () => {
  const dataset = parseTable("Contatos", [
    ["Email"],
    ["ana@example.com"],
    ["inválido"],
  ], "contacts");
  dataset.rows[0].selected = true;
  dataset.rows[0].category = "Clientes";
  dataset.rows[1].selected = true;
  dataset.rows[1].category = "Equipe";

  assert.deepEqual(visibleRows(dataset, "Clientes").map(({ index }) => index), [0]);
  assert.deepEqual(selectedEmails(dataset), ["ana@example.com"]);
});

test("assignCategory assigns the selected rows only", () => {
  const dataset = parseTable("Contatos", [
    ["Email"],
    ["ana@example.com"],
    ["bia@example.com"],
  ], "contacts");
  dataset.rows[0].selected = true;

  assert.equal(assignCategory(dataset, "Leads"), 1);
  assert.equal(dataset.rows[0].category, "Leads");
  assert.equal(dataset.rows[1].category, "");
});
