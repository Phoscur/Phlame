export const languages = {
  en: 'English',
  de: 'Deutsch',
  // TODO more languages and a way to activate them optionally
  // nl: 'Nederlands',
  // fr: 'Français',
  // pl: 'Polksi',
};

export const defaultLang = 'en';

const resources = {
  'resource.unknown': 'Unknown',
  'resource.metallic': 'Metals',
  'resource.crystalline': 'Crystals',
  'resource.liquid': 'Liquids',
  'resource.energy': 'Energy',
} as const;

const resourcesSingular = {
  'resource.metallic.singular': 'Metal',
  'resource.crystalline.singular': 'Crystal',
  'resource.liquid.singular': 'Liquid',
} as const;

export type ResourceEntry = keyof typeof resources;
type ResourceSingularEntry = keyof typeof resourcesSingular;

const buildings = {
  'building.missing': 'Missing',
  'building.plant': 'Plant',
  'building.mine': 'Mine',
  'building.silo': 'Silo',
  // display names for the live PhelopmentIdentifiers (engine/phelopments.ts)
  'building.mine-metallic': 'Metal Mine',
  'building.mine-crystalline': 'Crystal Mine',
  'building.mine-liquid': 'Liquid Synthesizer',
  'building.power-solar': 'Solar Plant',
  'building.power-fusion': 'Fusion Plant',
  'building.lab': 'Laboratory',
  'building.robotics': 'Robotics Factory',
  'building.nanites': 'Nanite Factory',
  'building.tech-energy': 'Energy Technology',
  'building.tech-computer': 'Computer Technology',
  'building.tech-laser': 'Laser Technology',
  'building.tech-ion': 'Ion Technology',
  'building.tech-shielding': 'Shielding Technology',
  'building.tech-plasma': 'Plasma Technology',
  'building.tech-hyperspace': 'Hyperspace Technology',
  'building.tech-network': 'Research Network',
  'building.tech-astrophysics': 'Astrophysics',
} as const;

export type BuildingEntry = keyof typeof buildings;

const basic = {
  en: {
    'number.locale': 'en-US',
    'app.confirm': 'Confirm',
    'building.about.mine-metallic':
      'Digs for the metal that every building is made of. The deeper it goes, the more energy it needs.',
    'building.about.mine-crystalline':
      'Breaks crystal out of the rock. The deeper it goes, the more energy it needs.',
    'building.about.mine-liquid':
      'Draws liquid out of the planet and refines it. A higher level needs more energy.',
    'building.about.power-solar':
      'Turns light into energy. When it is short, every mine yields less.',
    'building.about.lab':
      'Examines what fell from the sky. Every technology needs one, and each level finds out faster. While it changes its level, what this planet researches stands still.',
    'building.about.robotics':
      'Makes robots that build. The more there are, the faster every building of this planet goes up.',
    'building.about.nanites':
      'Makes machines too small to see. Every level halves the time that all building takes here.',
    'building.about.tech-computer':
      'Steers more at once than anyone could by hand. Machines too small to see need it.',
    'building.speed': 'Building',
    'building.output': 'Output',
    'building.stopped': 'It stands still until you raise its output.',
    'building.about.power-fusion':
      'Burns liquid for a lot of energy, and the more, the better energy is understood. Without liquid it stands still.',
    'research.speed': 'Research',
    'pace.building': 'Building speed',
    'pace.research': 'Research speed',
    'nav.interruptions': 'Extend laboratory during research',
    'research.short.tech-energy': 'Energy',
    'research.short.tech-computer': 'Computer',
    'research.short.tech-laser': 'Laser',
    'research.short.tech-ion': 'Ions',
    'research.short.tech-shielding': 'Shielding',
    'research.short.tech-plasma': 'Plasma',
    'research.short.tech-hyperspace': 'Hyperspace',
    'research.short.tech-network': 'Network',
    'research.short.tech-astrophysics': 'Astrophysics',
    'building.about.tech-energy':
      'How energy is made, stored and moved. Every fusion plant of the empire yields more with it.',
    'building.about.tech-laser':
      'Light that keeps together over any distance. Ions and plasma are held in place with it.',
    'building.about.tech-ion':
      'Atoms that lost a part of themselves, and can be steered since. Plasma is made of them.',
    'building.about.tech-shielding':
      'A field that lets nothing through. No one gets into hyperspace without one.',
    'building.about.tech-plasma':
      'Hotter than any rock can bear. The mines of every planet bring up more with it.',
    'building.about.tech-hyperspace':
      'A shorter way between two places than the straight one. News takes it as well.',
    'building.about.tech-astrophysics':
      'Where a planet lies that can be lived on. Level 1 makes room for a second one, and every second level after that for one more.',
    'building.about.tech-network':
      'Joins laboratories. With each level, the highest one of another planet helps with every research that it could do itself.',
    'building.needs': 'Needs first:',
    'building.locked': 'locked',
    'research.queue': 'Research',
    'research.busy': 'busy',
    'research.after.lab': 'Lab first',
    'building.after.research': 'In research',
    'research.interruption.off':
      'While a planet researches, its laboratory keeps its level. A switch in the menu allows both: the research then rests meanwhile.',
    'research.runs': 'Researching',
    'research.rests': 'Waits for the laboratory',
    'research.slot.rests': 'waits for the laboratory',
    'research.rests.why':
      'The laboratory of this planet changes its level. A research goes on once that is done.',
    'research.time': 'Research time',
    'research.complete': 'Complete',
    'building.energy.demand': 'Energy demand',
    'building.energy.supply': 'Energy supply',
    'building.short.never': 'At the present rates it never gets there.',
    'building.destroy.confirm': 'Destroy now',
    'building.destroy.keep': 'Keep it',
    'building.queue.full.short': 'Queue full',
    'building.short.ahead': 'The orders before it leave too little stock.',
    'app.cancel': 'Cancel',
    'building.queue.now': 'now',
    'building.queue.never': 'never',
    'building.queue.done': 'done in',
    'building.queue.slot.short': 'lacks stock',
    'building.queue.slot.never': 'no income',
    'building.queue.slot.blocked': 'waits for the order before it',
    'app.session': 'Session',
    'app.logout': 'Logout',
    'app.logout.description':
      'Logging out will disconnect the session. Currently there is no way to reconnect it!',
    'app.menu': 'Menu',
    'app.language': 'Language',
    'app.tick': 'Tick',
    'app.appearance': 'Appearance',
    'app.appearance.night': 'Night',
    'app.appearance.day': 'Day',
    'app.appearance.system': 'System',
    'nav.home': 'Home',
    'nav.planet': 'Planet',
    'nav.planets': 'Planets',
    'nav.buildings.far': 'Show buildings that are far off',
    'colony.room': 'Room for another planet',
    'colony.found': 'Found a colony',
    'planet.rename': 'Rename the planet',
    'planet.name': 'Name of the planet',
    'planet.name.keep': 'Keep this name',
    'planet.name.leave': 'Leave the name as it is',
    'nav.buildings': 'Buildings',
    'nav.technologies': 'Technologies',
    'nav.sandbox': 'Sandbox',
    'session.lost.hint':
      'Your session could not be loaded. Use Menu → Logout to start a fresh one.',
    'save.logout.description':
      'Logging out deletes the save in this browser. Export it first if you want to keep it.',
    'save.export': 'Export save',
    'save.import': 'Import save',
    'save.unreadable': 'a save that cannot be loaded',
    'migration.title': 'The rules of the game have changed',
    'migration.text':
      'So your orders were played once more under the new rules. Your old save stays as it is until you play on.',
    'migration.orders': 'Your orders',
    'migration.none.late': 'Nothing you ordered is done later than before.',
    'migration.order.unplayed': 'not ordered',
    'migration.order.open': 'not done yet',
    'migration.order.done': 'done already',
    'migration.better': 'Put my orders in a better order',
    'migration.better.text': 'The same orders at the same times, but first what is done sooner.',
    'migration.export': 'Export old save',
    'migration.accept': 'Play on',
    'save.import.changed': 'Your save changed in another tab, so nothing was replaced yet.',
    'save.import.refused.size': 'Not imported: this file is too large to be a Phlame save.',
    'save.import.refused.shape': 'Not imported: this file is not a Phlame save, or it is damaged.',
    'save.import.refused.universe':
      'Not imported: this save is from another universe, where other rules apply.',
    'save.import.refused.replay':
      'Not imported: replaying the orders in this save does not lead to the planet it shows.',
    'save.import.failed': 'Not imported: this browser could not store the save.',
    'resource.stock': 'Stock',
    'resource.full': 'Store full',
    'resource.perTick': 'per tick',
    ...resources,
    ...resourcesSingular,
    ...buildings,
    'building.queue': 'Build queue',
    'building.queue.builds': 'Building',
    'building.queue.downgrades': 'Downgrading',
    'building.queue.waits': 'Waiting',
    'building.queue.starts.now': 'Starts now',
    'building.queue.short': 'Lacks stock',
    'building.queue.blocked': 'Waits for the order before it',
    'building.time': 'Build time',
    'building.per.tick': '/tick',
    'building.done': 'Done in',
    'building.complete': 'Complete',
    'building.wait.never': 'no income',
    'building.state.unbuilt': 'not built',
    'building.state.planned': 'marked-out site',
    'building.state.running': 'running',
    'building.state.idle': 'idle',
    'building.state.building': 'under construction',
    'building.state.halted': 'halted',
    'building.level': 'Level',
    'building.action.downgrade': 'Downgrade',
    'building.action.destroy': 'Destroy',
  },
  de: {
    'number.locale': 'de-DE',
    'app.confirm': 'Bestätigen',
    'building.about.mine-metallic':
      'Fördert das Metall, aus dem jedes Gebäude besteht. Je tiefer sie reicht, desto mehr Energie braucht sie.',
    'building.about.mine-crystalline':
      'Bricht Kristall aus dem Fels. Je tiefer sie reicht, desto mehr Energie braucht sie.',
    'building.about.mine-liquid':
      'Holt Gas aus dem Planeten und bereitet es auf. Eine höhere Stufe braucht mehr Energie.',
    'building.about.power-solar': 'Macht aus Licht Energie. Fehlt sie, liefert jede Mine weniger.',
    'building.about.lab':
      'Untersucht, was vom Himmel fiel. Jede Technologie braucht eines, und jede Stufe forscht schneller. Während es seine Stufe wechselt, ruht, was dieser Planet erforscht.',
    'building.about.robotics':
      'Stellt Roboter her, die bauen. Je mehr es sind, desto schneller wächst jedes Gebäude hier.',
    'building.about.nanites':
      'Stellt Maschinen her, die niemand sieht. Jede Stufe halbiert die Zeit, die das Bauen hier dauert.',
    'building.about.tech-computer':
      'Steuert mehr zugleich, als es von Hand ginge. Maschinen, die niemand sieht, brauchen das.',
    'building.speed': 'Bautempo',
    'building.output': 'Leistung',
    'building.stopped': 'Steht still, bis du die Leistung wieder erhöhst.',
    'building.about.power-fusion':
      'Verbrennt Flüssiges für viel Energie, umso mehr, je weiter die Energietechnik ist. Ist nichts mehr da, steht das Kraftwerk still.',
    'research.speed': 'Tempo',
    'pace.building': 'Bautempo',
    'pace.research': 'Forschungstempo',
    'nav.interruptions': 'Labor trotz Forschung ausbauen',
    'research.short.tech-energy': 'Energie',
    'research.short.tech-computer': 'Computer',
    'research.short.tech-laser': 'Laser',
    'research.short.tech-ion': 'Ionen',
    'research.short.tech-shielding': 'Schilde',
    'research.short.tech-plasma': 'Plasma',
    'research.short.tech-hyperspace': 'Hyperraum',
    'research.short.tech-network': 'Netz',
    'research.short.tech-astrophysics': 'Astrophysik',
    'building.about.tech-energy':
      'Wie man Energie gewinnt, speichert und bewegt. Jedes Fusionskraftwerk des Reichs liefert damit mehr.',
    'building.about.tech-laser':
      'Licht, das über jede Entfernung zusammenbleibt. Ionen und Plasma hält man damit fest.',
    'building.about.tech-ion':
      'Atome, denen ein Teil fehlt und die sich seitdem lenken lassen. Aus ihnen besteht Plasma.',
    'building.about.tech-shielding':
      'Ein Feld, das nichts durchlässt. Ohne eines kommt niemand in den Hyperraum.',
    'building.about.tech-plasma':
      'Heißer, als Fels es aushält. Damit fördern die Minen aller Planeten mehr.',
    'building.about.tech-hyperspace':
      'Ein kürzerer Weg zwischen zwei Orten als der gerade. Auch Nachrichten nehmen ihn.',
    'building.about.tech-astrophysics':
      'Wo ein Planet liegt, auf dem man leben kann. Stufe 1 schafft Platz für einen zweiten, danach jede zweite Stufe für einen weiteren.',
    'building.about.tech-network':
      'Verbindet Labore. Mit jeder Stufe hilft das höchste eines weiteren Planeten bei allem, was es selbst erforschen könnte.',
    'building.needs': 'Braucht zuerst:',
    'building.locked': 'gesperrt',
    'research.queue': 'Forschung',
    'research.busy': 'belegt',
    'research.after.lab': 'Erst Labor',
    'building.after.research': 'Forscht',
    'research.interruption.off':
      'Solange ein Planet forscht, behält sein Labor die Stufe. Ein Schalter im Menü erlaubt beides: Die Forschung ruht dann so lange.',
    'research.runs': 'Forscht',
    'research.rests': 'Wartet auf das Labor',
    'research.slot.rests': 'wartet auf das Labor',
    'research.rests.why':
      'Das Labor dieses Planeten wechselt seine Stufe. Danach geht die Forschung weiter.',
    'research.time': 'Forschungszeit',
    'research.complete': 'Ausgeforscht',
    'building.energy.demand': 'Energiebedarf',
    'building.energy.supply': 'Energieertrag',
    'building.short.never': 'Bei gleicher Produktion reicht es nie.',
    'building.destroy.confirm': 'Jetzt abreißen',
    'building.destroy.keep': 'Behalten',
    'building.queue.full.short': 'Liste voll',
    'building.short.ahead': 'Die Aufträge davor lassen zu wenig Vorrat übrig.',
    'app.cancel': 'Abbrechen',
    'building.queue.now': 'gleich',
    'building.queue.never': 'nie',
    'building.queue.done': 'fertig in',
    'building.queue.slot.short': 'Rohstoffe fehlen',
    'building.queue.slot.never': 'kein Zufluss',
    'building.queue.slot.blocked': 'wartet auf den Bau davor',
    'app.session': 'Session',
    'app.logout': 'Ausloggen',
    'app.logout.description':
      'Session verlassen. Derzeit gibt es keinen Weg sich wieder zu verbinden!',
    'app.menu': 'Menü',
    'app.language': 'Sprache',
    'app.tick': 'Tick',
    'app.appearance': 'Darstellung',
    'app.appearance.night': 'Nacht',
    'app.appearance.day': 'Tag',
    'app.appearance.system': 'System',
    'nav.home': 'Übersicht',
    'nav.planet': 'Planet',
    'nav.planets': 'Planeten',
    'nav.buildings.far': 'Auch ferne Gebäude zeigen',
    'colony.room': 'Platz für einen weiteren Planeten',
    'colony.found': 'Kolonie gründen',
    'planet.rename': 'Planet umbenennen',
    'planet.name': 'Name des Planeten',
    'planet.name.keep': 'Namen übernehmen',
    'planet.name.leave': 'Namen lassen, wie er ist',
    'nav.buildings': 'Gebäude',
    'nav.technologies': 'Technologien',
    'nav.sandbox': 'Sandbox',
    'session.lost.hint':
      'Deine Session konnte nicht geladen werden. Über Menü → Ausloggen kannst du eine neue starten.',
    'save.logout.description':
      'Ausloggen löscht den Spielstand in diesem Browser. Exportiere ihn vorher, wenn du ihn behalten willst.',
    'save.export': 'Spielstand exportieren',
    'save.import': 'Spielstand importieren',
    'save.unreadable': 'ein Spielstand, der nicht geladen werden kann',
    'migration.title': 'Die Spielregeln haben sich geändert',
    'migration.text':
      'Deshalb wurden deine Befehle nach den neuen Regeln noch einmal gespielt. Dein alter Spielstand bleibt, wie er ist, bis du weiterspielst.',
    'migration.orders': 'Deine Befehle',
    'migration.none.late': 'Nichts, was du bestellt hast, wird später fertig als vorher.',
    'migration.order.unplayed': 'nicht bestellt',
    'migration.order.open': 'noch nicht fertig',
    'migration.order.done': 'schon fertig',
    'migration.better': 'Meine Befehle besser ordnen',
    'migration.better.text':
      'Dieselben Befehle zu denselben Zeiten, aber zuerst, was früher fertig wird.',
    'migration.export': 'Alten Stand exportieren',
    'migration.accept': 'Weiterspielen',
    'save.import.changed':
      'Dein Spielstand hat sich in einem anderen Tab geändert, deshalb wurde noch nichts ersetzt.',
    'save.import.refused.size':
      'Nicht importiert: Diese Datei ist zu groß für einen Phlame-Spielstand.',
    'save.import.refused.shape':
      'Nicht importiert: Diese Datei ist kein Phlame-Spielstand, oder sie ist beschädigt.',
    'save.import.refused.universe':
      'Nicht importiert: Dieser Spielstand stammt aus einem anderen Universum, in dem andere Regeln gelten.',
    'save.import.refused.replay':
      'Nicht importiert: Die Befehle in diesem Spielstand führen nicht zu dem Planeten, den er zeigt.',
    'save.import.failed': 'Nicht importiert: Dieser Browser konnte den Spielstand nicht speichern.',
    'resource.stock': 'Vorrat',
    'resource.full': 'Lager voll',
    'resource.perTick': 'je Tick',
    'resource.unknown': 'Unbekannt',
    'resource.metallic': 'Metalle',
    'resource.crystalline': 'Kristalline',
    'resource.liquid': 'Gas',
    'resource.energy': 'Energie',
    'resource.metallic.singular': 'Metall',
    'resource.crystalline.singular': 'Kristall',
    'resource.liquid.singular': 'Gas',
    'building.missing': 'Fehlt',
    'building.mine-metallic': 'Metallmine',
    'building.mine-crystalline': 'Kristallmine',
    'building.mine-liquid': 'Gas-Synthetisierer',
    'building.power-solar': 'Solarkraftwerk',
    'building.power-fusion': 'Fusionskraftwerk',
    'building.lab': 'Labor',
    'building.robotics': 'Roboterfabrik',
    'building.nanites': 'Nanitenfabrik',
    'building.tech-energy': 'Energietechnik',
    'building.tech-computer': 'Computertechnik',
    'building.tech-laser': 'Lasertechnik',
    'building.tech-ion': 'Ionentechnik',
    'building.tech-shielding': 'Schildtechnik',
    'building.tech-plasma': 'Plasmatechnik',
    'building.tech-hyperspace': 'Hyperraumtechnik',
    'building.tech-network': 'Forschungsnetz',
    'building.queue': 'Bauliste',
    'building.queue.builds': 'Im Bau',
    'building.queue.downgrades': 'Im Rückbau',
    'building.queue.waits': 'Wartet',
    'building.queue.starts.now': 'Beginnt jetzt',
    'building.queue.short': 'Rohstoffe fehlen',
    'building.queue.blocked': 'Wartet auf den Bau davor',
    'building.time': 'Bauzeit',
    'building.per.tick': '/Tick',
    'building.done': 'Fertig in',
    'building.complete': 'Voll ausgebaut',
    'building.wait.never': 'kein Zufluss',
    'building.state.unbuilt': 'nicht gebaut',
    'building.state.planned': 'abgesteckter Bauplatz',
    'building.state.running': 'läuft',
    'building.state.idle': 'ruht',
    'building.state.building': 'im Bau',
    'building.state.halted': 'angehalten',
    'building.level': 'Stufe',
    'building.action.downgrade': 'Zurückbauen',
    'building.action.destroy': 'Abreißen',
  },
} as const;

type BasicIndex = (typeof basic)[typeof defaultLang];
type BasicEntry = keyof BasicIndex;
export type SlottedTranslate = (index: BasicIndex, ...args: BasicEntry[]) => string;

const composite = {
  // requires the BasicIndex to be fully translated to compose!
  en: {
    'resource.amount': (t: BasicIndex, resource: ResourceEntry = 'resource.unknown', amount = 0) =>
      amount === 1
        ? `1 ${t[(resource + '.singular') as ResourceSingularEntry]}`
        : `${amount} ${t[resource]}`,
    'resource.energy.use': (_t: BasicIndex, used = '', supply = '') => `${used} of ${supply} used`,
    'building.picture': (_t: BasicIndex, name = '', level = 0, state = '') =>
      `${name}, level ${level}, ${state}`,
    'building.build.to': (_t: BasicIndex, name = '', level = 0) => `Build ${name}, level ${level}`,
    'building.upgrade.to': (_t: BasicIndex, name = '', level = 0) =>
      `Upgrade ${name} to level ${level}`,
    'research.to': (_t: BasicIndex, name = '', level = 0) => `Research ${name}, level ${level}`,
    'building.production': (_t: BasicIndex, resource = '') => `${resource} per tick`,
    percent: (_t: BasicIndex, percent = 0) => `${percent}%`,
    'building.consumption': (_t: BasicIndex, resource = '') => `${resource} burnt per tick`,
    'building.fuel.lasts': (_t: BasicIndex, resource = '', time = '') =>
      `Burns more than comes in (${resource}): in ${time} it stands still.`,
    'research.boosts': (_t: BasicIndex, boosts = '') => `Each level: ${boosts}`,
    'building.cost': (_t: BasicIndex, resource = '') => `Cost in ${resource.toLowerCase()}`,
    'building.queue.cancel': (_t: BasicIndex, name = '', level = 0) =>
      `Cancel ${name}, level ${level}`,
    'building.queue.count': (_t: BasicIndex, orders = 0, slots = 0) => `${orders} of ${slots}`,
    'building.queue.up': (_t: BasicIndex, name = '', level = 0) => `${name} to level ${level}`,
    'building.queue.down': (_t: BasicIndex, name = '', level = 0) =>
      `${name} down to level ${level}`,
    'building.energy.short': (_t: BasicIndex, percent = 0) =>
      `Energy is short: the mines work at ${percent}%.`,
    'building.short': (_t: BasicIndex, list = '') => `Missing: ${list}`,
    'building.short.amount': (_t: BasicIndex, amount = '', resource = '') =>
      `${amount} ${resource.toLowerCase()}`,
    'building.destroy.ask': (_t: BasicIndex, name = '') =>
      `Destroy ${name}? It goes back to level 0.`,
    'building.action.research': (t: BasicIndex, building: BuildingEntry = 'building.missing') =>
      `Research ${t[building]}`,
    'migration.order.later': (_t: BasicIndex, time = '') => `${time} later`,
    'migration.order.sooner': (_t: BasicIndex, time = '') => `${time} sooner`,
    'migration.more': (_t: BasicIndex, count = 0) => `${count} more`,
    'migration.all': (_t: BasicIndex, count = 0) => `${count} done sooner`,
    'save.summary': (_t: BasicIndex, empire = '', commands = 0, tick = 0) =>
      `${empire} (${commands === 1 ? '1 order' : `${commands} orders`}, tick ${tick})`,
    'save.import.description': (_t: BasicIndex, stored = '', imported = '') =>
      `This replaces the save in this browser: ${stored}. ` +
      `Export it first if you want to keep it. The file holds: ${imported}.`,
    'save.import.refused.ahead': (_t: BasicIndex, ticks = 0) =>
      `Not imported: this save is ${ticks === 1 ? '1 tick' : `${ticks} ticks`} ahead of the ` +
      `clock on this device. Check the clock, or import it again later.`,
  },
  de: {
    'building.picture': (_t: BasicIndex, name = '', level = 0, state = '') =>
      `${name}, Stufe ${level}, ${state}`,
    'building.build.to': (_t: BasicIndex, name = '', level = 0) => `${name} bauen, Stufe ${level}`,
    'building.upgrade.to': (_t: BasicIndex, name = '', level = 0) =>
      `${name} auf Stufe ${level} ausbauen`,
    'research.to': (_t: BasicIndex, name = '', level = 0) => `${name} erforschen, Stufe ${level}`,
    'building.production': (_t: BasicIndex, resource = '') => `${resource} je Tick`,
    percent: (_t: BasicIndex, percent = 0) => `${percent} %`,
    'building.consumption': (_t: BasicIndex, resource = '') => `${resource} verbraucht je Tick`,
    'building.fuel.lasts': (_t: BasicIndex, resource = '', time = '') =>
      `Verbraucht mehr, als nachkommt (${resource}): Steht in ${time} still.`,
    'research.boosts': (_t: BasicIndex, boosts = '') => `Je Stufe: ${boosts}`,
    'building.cost': (_t: BasicIndex, resource = '') => `Kosten in ${resource}`,
    'building.queue.cancel': (_t: BasicIndex, name = '', level = 0) =>
      `${name}, Stufe ${level} abbrechen`,
    'building.queue.count': (_t: BasicIndex, orders = 0, slots = 0) => `${orders} von ${slots}`,
    'building.queue.up': (_t: BasicIndex, name = '', level = 0) => `${name} auf Stufe ${level}`,
    'building.queue.down': (_t: BasicIndex, name = '', level = 0) =>
      `${name} zurück auf Stufe ${level}`,
    'building.energy.short': (_t: BasicIndex, percent = 0) =>
      `Die Energie reicht nicht: Die Minen arbeiten mit ${percent} %.`,
    'building.short': (_t: BasicIndex, list = '') => `Es fehlen: ${list}`,
    'building.short.amount': (_t: BasicIndex, amount = '', resource = '') =>
      `${amount} ${resource}`,
    'building.destroy.ask': (_t: BasicIndex, name = '') =>
      `${name} abreißen? Das Gebäude fällt auf Stufe 0 zurück.`,
    'resource.energy.use': (_t: BasicIndex, used = '', supply = '') =>
      `${used} von ${supply} verbraucht`,
    'migration.order.later': (_t: BasicIndex, time = '') => `${time} später`,
    'migration.order.sooner': (_t: BasicIndex, time = '') => `${time} früher`,
    'migration.more': (_t: BasicIndex, count = 0) => `${count} weitere`,
    'migration.all': (_t: BasicIndex, count = 0) => `${count} früher fertig`,
    'save.summary': (_t: BasicIndex, empire = '', commands = 0, tick = 0) =>
      `${empire} (${commands === 1 ? '1 Befehl' : `${commands} Befehle`}, Tick ${tick})`,
    'save.import.description': (_t: BasicIndex, stored = '', imported = '') =>
      `Das ersetzt den Spielstand in diesem Browser: ${stored}. ` +
      `Exportiere ihn vorher, wenn du ihn behalten willst. Die Datei enthält: ${imported}.`,
    'save.import.refused.ahead': (_t: BasicIndex, ticks = 0) =>
      `Nicht importiert: Dieser Spielstand ist der Uhr dieses Geräts ` +
      `${ticks === 1 ? '1 Tick' : `${ticks} Ticks`} voraus. ` +
      `Prüfe die Uhr oder importiere ihn später noch einmal.`,
  },
} as const;

type EntriesSlotsIndex = (typeof composite)[typeof defaultLang];
type EntryWithSlots = keyof EntriesSlotsIndex;

export const index = {
  en: {
    ...basic.en,
    ...composite.en,
  },
  de: {
    ...basic.de,
    ...composite.de,
  },
} as const;

export type TranslationIndex = (typeof index)[typeof defaultLang];
export type Entry = keyof TranslationIndex;
export type Language = keyof typeof languages;

export function getLangFromUrl(url: URL) {
  const [, lang] = url.pathname.split('/');
  if (lang in basic) return lang as Language;
  return defaultLang;
}

type Tail<T extends any[]> = T extends [any, ...infer R] ? R : never;

export type I18n = <Key extends Entry>(
  key: Key,
  ...slots: Key extends EntryWithSlots ? Tail<Parameters<EntriesSlotsIndex[Key]>> : []
) => string;

const FALLBACK_LANGUAGE: Language = defaultLang;

export function useTranslations(lang: Language = defaultLang): I18n {
  return function t(key, ...slots) {
    const translations = index[lang] as TranslationIndex;
    let f = translations[key];
    if (FALLBACK_LANGUAGE && !f) {
      f = (index[FALLBACK_LANGUAGE] as TranslationIndex)[key];
    }
    if (!f) {
      throw new Error('Missing ' + lang + ' translation for: ' + key);
    }
    if (typeof f === 'string') {
      return f;
    }
    // we only use types for autocompletion and compile time checking, there are no runtime checks if given slots actually match
    return (f as SlottedTranslate)(translations, ...(slots as Tail<Parameters<SlottedTranslate>>));
  };
}

// inspired by https://docs.astro.build/en/recipes/i18n/
