import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanSourceHosts,
  describeUiClick,
  normalizeSourceKey,
  trafficSourceDescription,
  trafficSourceLabel,
} from "../src/lib/analytics-ui.ts";

test("kliknięcia UI mają czytelne nazwy zamiast surowych kluczy", () => {
  assert.match(describeUiClick("home_catalog"), /Odkryj katalogi/);
  assert.equal(describeUiClick("nav_gallery"), "Menu — Galeria");
  assert.equal(describeUiClick("section_o-autorze"), "Nawigacja sekcji — O autorze");
  assert.equal(describeUiClick("nowy_przycisk_testowy"), "Nowy przycisk testowy");
});

test("domeny Facebooka i inne źródła są łączone w czytelne grupy", () => {
  for (const host of ["facebook.com", "www.facebook.com", "m.facebook.com", "l.facebook.com", "lm.facebook.com", "web.facebook.com"]) {
    assert.equal(normalizeSourceKey(host), "facebook", host);
  }
  assert.equal(normalizeSourceKey("instagram.com"), "instagram");
  assert.equal(normalizeSourceKey("l.instagram.com"), "instagram");
  assert.equal(normalizeSourceKey("www.google.pl"), "google");
  assert.equal(normalizeSourceKey("bing.com"), "search");
  assert.equal(normalizeSourceKey("cortez-malarz.pl"), "direct");
  assert.equal(normalizeSourceKey("www.cortez-malarz.pl"), "direct");
  assert.equal(normalizeSourceKey("(bezpośrednie)"), "direct");
  assert.equal(normalizeSourceKey(""), "direct");
  assert.equal(normalizeSourceKey("example.com"), "example.com");
  assert.equal(trafficSourceLabel("facebook"), "Facebook");
  assert.equal(trafficSourceLabel("example.com"), "example.com");
});

test("opis źródła ruchu wyjaśnia bezpośrednie i pokazuje domeny składowe", () => {
  assert.deepEqual(cleanSourceHosts(["L.Facebook.com", "l.facebook.com", "(bezpośrednie)", ""]), ["l.facebook.com"]);
  assert.match(trafficSourceDescription("direct", []), /wpisany adres/);
  assert.equal(trafficSourceDescription("facebook", ["l.facebook.com", "m.facebook.com"]), "l.facebook.com, m.facebook.com");
});
