import { SHIP_CATALOG, shipById } from './shipCatalog.js';

// Run once on archive load, after validation. Public contacts have no Hull.
export function upgradeHull(ship, fallbackId) {
  if (!ship || ship.hull == null) return;
  const hasThresholds = ship.major != null && ship.severe != null;
  if (hasThresholds && ship.hullRevision === 2) return;
  const book = shipById(ship.catalogId) || SHIP_CATALOG.find(s => s.name === ship.hullClass)
    || shipById(fallbackId);
  const before = hasThresholds ? book?.previousHull : book?.legacyHull;
  if (book && ship.maxHull === before) {
    ship.hull = ship.hull === 0 ? 0 : Math.min(book.hull, Math.max(1, Math.round(ship.hull * book.hull / ship.maxHull)));
    ship.maxHull = book.hull;
  }
  ship.hullRevision = 2;
  if (hasThresholds) return;
  // An unrecognized or customized frame keeps its pools.
  const slots = (ship.shieldArcs || ship.armorSlots)?.maxPerArc ?? 0;
  ship.major = book?.major ?? Math.max(2, Math.round(2 + (ship.maxHull || 20) * .12 / .9 + slots / 4));
  ship.severe = book?.severe ?? ship.major * 2;
}

export function upgradeFleet({ starship, maps }) {
  upgradeHull(starship, starship.hullClass === 'Light Freighter (Tier 2)' ? 'core-hauler' : undefined);
  for (const contact of starship.combat?.contacts || []) {
    upgradeHull(contact, contact.model === 'fighter' ? 'space-superiority-fighter' : 'core-corvette');
  }
  for (const { naval } of maps) {
    if (!naval) continue;
    for (const c of [...naval.contacts, ...(naval.reserve || [])]) {
      const fallback = c.id === 'skarrh' ? 'core-corvette' :
        c.model === 'fighter' && c.id.startsWith('fighter-') ? 'space-superiority-fighter' : undefined;
      upgradeHull(c.privateShip, fallback);
    }
  }
}
