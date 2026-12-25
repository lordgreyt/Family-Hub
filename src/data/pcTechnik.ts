/**
 * Inhalte für die Kinder-Lernseite „PC-Technik" (Family Hub).
 * Sprache bewusst einfach und in Du-Form, alle Beispiele kindgerecht.
 */

export type PcCategoryId = 'inside' | 'outside' | 'network';

export interface PcCategory {
  id: PcCategoryId;
  title: string;
  subtitle: string;
  emoji: string;
  accent: string;
  tint: string;
}

export interface PcItem {
  id: string;
  category: PcCategoryId;
  name: string;
  nickname: string;
  what: string;
  compare?: string;
  fact?: string;
}

export interface PcQuizQuestion {
  question: string;
  answers: string[];
  correct: number;
  explanation: string;
}

export const PC_CATEGORIES: PcCategory[] = [
  {
    id: 'inside',
    title: 'Im PC drin',
    subtitle: 'Das steckt im Computer-Gehäuse',
    emoji: '🔧',
    accent: '#6D5DF0',
    tint: '#EFEBFF',
  },
  {
    id: 'outside',
    title: 'Von außen',
    subtitle: 'Was du siehst und anfasst',
    emoji: '🖥️',
    accent: '#20BFA9',
    tint: '#E6F7F3',
  },
  {
    id: 'network',
    title: 'Netzwerk & Internet',
    subtitle: 'Wie Computer miteinander sprechen',
    emoji: '🌐',
    accent: '#FF9F2D',
    tint: '#FFF3E2',
  },
];

export const PC_ITEMS: PcItem[] = [
  // ── Im PC drin ───────────────────────────────────────────────────────────
  {
    id: 'case',
    category: 'inside',
    name: 'Gehäuse',
    nickname: 'Das Haus',
    what: 'Das Gehäuse hält alle Teile des Computers zusammen und schützt sie vor Staub und Stößen. Vorne (oder oben) hat es den Einschaltknopf und ein paar USB-Buchsen.',
    compare: 'Wie ein Haus, in dem alle Computer-Teile wohnen.',
    fact: 'Manche Gehäuse haben eine Glasscheibe – dann kann man zusehen, wie es drinnen bunt leuchtet.',
  },
  {
    id: 'mainboard',
    category: 'inside',
    name: 'Mainboard',
    nickname: 'Die Hauptplatine',
    what: 'Das Mainboard ist die große Platte, auf der fast alles festgemacht wird. Dünne Leitungen darauf sind wie Straßen: Sie transportieren Strom und Daten zwischen den Bauteilen.',
    compare: 'Wie eine Stadt mit vielen Straßen, die alle Orte miteinander verbinden.',
    fact: 'Alles, was im PC steckt, hängt als Erstes am Mainboard – auch der Prozessor und der Arbeitsspeicher.',
  },
  {
    id: 'cpu',
    category: 'inside',
    name: 'Prozessor (CPU)',
    nickname: 'Das Gehirn',
    what: 'Der Prozessor rechnet blitzschnell und sagt allen anderen Teilen, was sie tun sollen. Jedes Programm, jedes Spiel und jede Taste, die du drückst, kommt bei ihm an.',
    compare: 'Ein Prozessor mit 8 Kernen ist wie 8 Köpfe, die gleichzeitig arbeiten.',
    fact: 'Ein moderner Prozessor schafft Milliarden kleiner Rechenschritte in einer einzigen Sekunde.',
  },
  {
    id: 'ram',
    category: 'inside',
    name: 'Arbeitsspeicher (RAM)',
    nickname: 'Der Schreibtisch',
    what: 'Im Arbeitsspeicher legt der Computer alles ab, was er gerade braucht – zum Beispiel das Spiel, das offen ist. Er ist blitzschnell, aber nur solange der Strom an ist.',
    compare: 'Wie ein Schreibtisch: Was du gerade brauchst, liegt griffbereit. Beim Ausschalten wird er abgeräumt.',
    fact: 'Mehr RAM heißt: Du kannst mehr Programme gleichzeitig offen haben, ohne dass alles ruckelt.',
  },
  {
    id: 'gpu',
    category: 'inside',
    name: 'Grafikkarte (GPU)',
    nickname: 'Der Maler',
    what: 'Die Grafikkarte rechnet Bilder aus und schickt sie an den Monitor. Für Spiele, Videos und 3D-Welten ist sie besonders wichtig.',
    compare: 'Wie ein zweiter kleiner Rechner, der besonders gut malen kann.',
    fact: 'In einer Grafikkarte stecken oft mehr winzige Rechenkerne als in einem Prozessor – aber sie sind auf Bilder spezialisiert.',
  },
  {
    id: 'ssd',
    category: 'inside',
    name: 'SSD / Festplatte',
    nickname: 'Der Schrank',
    what: 'Hier bleiben deine Dateien, Spiele, Fotos und das Betriebssystem – auch wenn der Computer ausgeschaltet ist. Eine SSD hat keine beweglichen Teile und ist deshalb viel schneller als eine alte Festplatte.',
    compare: 'Wie ein Schrank, in dem alles aufbewahrt wird, was nicht verloren gehen darf.',
    fact: 'Eine alte Festplatte dreht eine kleine Scheibe wie ein Plattenspieler. Eine SSD braucht das nicht und ist deshalb leise und schnell.',
  },
  {
    id: 'psu',
    category: 'inside',
    name: 'Netzteil',
    nickname: 'Das Kraftwerk',
    what: 'Das Netzteil holt den Strom aus der Steckdose (230 Volt) und macht daraus den viel schwächeren Strom, den die Computerteile brauchen. Dann verteilt es ihn an alle.',
    compare: 'Wie ein Herz, das alle Teile mit Energie versorgt.',
    fact: 'Ohne Netzteil würde kein einziges Teil im PC angehen – auch der Einschaltknopf nicht.',
  },
  {
    id: 'cooler',
    category: 'inside',
    name: 'Kühler & Lüfter',
    nickname: 'Die Klimaanlage',
    what: 'Beim Rechnen wird der Prozessor richtig heiß. Ein Kühler aus Metall nimmt die Wärme auf, und ein Lüfter bläst die warme Luft hinaus.',
    compare: 'Wie ein Ventilator an einem heißen Sommertag.',
    fact: 'Ohne Kühlung würde ein Prozessor schon nach wenigen Sekunden zu heiß werden und sich zum Schutz abschalten.',
  },

  // ── Von außen ────────────────────────────────────────────────────────────
  {
    id: 'monitor',
    category: 'outside',
    name: 'Monitor',
    nickname: 'Die Augen',
    what: 'Der Monitor zeigt dir, was der Computer macht. Das Bild besteht aus Millionen winziger Lichtpunkte, den Pixeln, die zusammen ein Bild ergeben.',
    compare: 'Wie ein Fenster, durch das du in die Welt des Computers schaust.',
    fact: 'Ein Full-HD-Bildschirm hat etwa 2 Millionen Pixel. Aus der Nähe sieht man sie als kleine Punkte.',
  },
  {
    id: 'keyboard',
    category: 'outside',
    name: 'Tastatur',
    nickname: 'Die Schreibmaschine',
    what: 'Mit der Tastatur tippst du Buchstaben, Zahlen und Befehle. Jede Taste schickt ein Signal an den Computer: „Das wurde gedrückt!“',
    compare: 'Wie ein Briefkasten: Du wirfst etwas ein, und der Computer bekommt es.',
    fact: 'Die oberste Buchstabenreihe heißt QWERTZ – deshalb heißen Tastaturen in Deutschland so.',
  },
  {
    id: 'mouse',
    category: 'outside',
    name: 'Maus',
    nickname: 'Der Zeiger-Führer',
    what: 'Mit der Maus (oder dem Finger auf dem Touchpad) bewegst du den Pfeil auf dem Bildschirm. Klickst du, öffnet sich etwas oder du markierst es.',
    compare: 'Wie eine Fernbedienung für den kleinen Pfeil auf dem Bildschirm.',
    fact: 'Die erste Maus war aus Holz und hatte ein Rad aus Metall – erfunden 1964.',
  },
  {
    id: 'speaker',
    category: 'outside',
    name: 'Lautsprecher',
    nickname: 'Die Stimme',
    what: 'Lautsprecher und Kopfhörer machen Töne hörbar: Musik, Videos und Spielgeräusche. Sie sind die Ausgabe für deine Ohren.',
    compare: 'Wie ein kleiner Trommel, die ganz schnell schwingt und dabei Luft zum Klingen bringt.',
    fact: 'Ein Lautsprecher schwingt eine Membran viele hundert Mal pro Sekunde – deshalb hörst du einen Ton.',
  },
  {
    id: 'usb',
    category: 'outside',
    name: 'USB-Stick',
    nickname: 'Der Rucksack',
    what: 'Ein USB-Stick ist ein kleiner Speicher zum Mitnehmen. Du steckst ihn in eine USB-Buchse und kannst Dateien hin und her kopieren.',
    compare: 'Wie ein Rucksack, in dem du Dateien mit auf Reisen nimmst.',
    fact: 'USB heißt ausgesprochen „Universal Serial Bus“ – auf Deutsch etwa „Allzweck-Anschluss“.',
  },

  // ── Netzwerk & Internet ──────────────────────────────────────────────────
  {
    id: 'router',
    category: 'network',
    name: 'Router',
    nickname: 'Das Tor zum Internet',
    what: 'Der Router verbindet dein Zuhause mit dem Internet und verteilt es an Handy, Tablet, PC und Fernseher – per Kabel oder WLAN.',
    compare: 'Wie ein Postamt: Er weiß, welches Daten-Päckchen wohin muss.',
    fact: 'Die meisten Router zu Hause sehen aus wie eine kleine Box mit Antennen – die FRITZ!Box ist so ein Router.',
  },
  {
    id: 'lan',
    category: 'network',
    name: 'LAN-Kabel',
    nickname: 'Die schnelle Straße',
    what: 'Ein LAN-Kabel (auch Netzwerkkabel genannt) verbindet ein Gerät direkt mit dem Router. Der Stecker heißt RJ45 und hat 8 kleine goldene Kontakte.',
    compare: 'Wie eine Autobahn ohne Umwege – schnell und stabil.',
    fact: 'Mit Kabel ist das Internet meist schneller und stabiler als über WLAN – deshalb hängen wichtige Geräte oft am Kabel.',
  },
  {
    id: 'wifi',
    category: 'network',
    name: 'WLAN',
    nickname: 'Unsichtbare Funkwellen',
    what: 'WLAN schickt die Daten durch die Luft. Der Router sendet unsichtbare Funkwellen, die dein Handy oder Laptop empfängt – ganz ohne Kabel.',
    compare: 'Wie ein Rufen durch den Raum – man braucht keine Schnur, um es zu hören.',
    fact: 'Dicke Wände und große Entfernung machen das WLAN schwächer. Deshalb ist es direkt neben dem Router am schnellsten.',
  },
  {
    id: 'switch',
    category: 'network',
    name: 'Switch',
    nickname: 'Die Mehrfachsteckdose',
    what: 'Ein Switch hat viele Netzwerk-Buchsen. So bekommen mehrere Geräte gleichzeitig ein Kabel zum Router – zum Beispiel PC, Fernseher und Spielkonsole.',
    compare: 'Wie eine Mehrfachsteckdose, aber für Netzwerkkabel.',
    fact: 'Ein Switch merkt sich, welches Gerät an welcher Buchse hängt, und schickt die Daten nur dorthin, wo sie gebraucht werden.',
  },
  {
    id: 'server',
    category: 'network',
    name: 'Server',
    nickname: 'Der immer wache Computer',
    what: 'Ein Server ist ein großer Computer, der Tag und Nacht läuft. Er speichert Webseiten, Spiele oder Videos und schickt sie dir, wenn du sie öffnest.',
    compare: 'Wie eine Bibliothek, die niemals schließt und dir jedes Buch sofort bringt.',
    fact: 'Große Firmen haben ganze Hallen voller Server. In einem Rechenzentrum stehen tausende Computer nebeneinander.',
  },
  {
    id: 'internet',
    category: 'network',
    name: 'Internet',
    nickname: 'Das Netz der Netze',
    what: 'Das Internet verbindet Computer auf der ganzen Welt miteinander. Wenn du eine Nachricht schickst, reisen die Daten in vielen kleinen Päckchen durch Kabel und Funk – bis sie beim anderen ankommen.',
    compare: 'Wie ein weltweites Postnetz, in dem jeder jeden erreichen kann.',
    fact: 'Unter dem Meer liegen riesige Kabel, die Länder miteinander verbinden – durch sie reisen die meisten Daten.',
  },
];

export const PC_QUIZ: PcQuizQuestion[] = [
  {
    question: 'Welcher Teil ist das Gehirn des Computers?',
    answers: ['Der Monitor', 'Der Prozessor (CPU)', 'Das Gehäuse'],
    correct: 1,
    explanation: 'Der Prozessor rechnet und steuert alles – er ist wie das Gehirn.',
  },
  {
    question: 'Was passiert mit den Daten im Arbeitsspeicher (RAM), wenn der PC ausgeschaltet wird?',
    answers: ['Sie sind weg', 'Sie bleiben für immer', 'Sie werden gedruckt'],
    correct: 0,
    explanation: 'Der Arbeitsspeicher ist wie ein Schreibtisch, der beim Ausschalten leergeräumt wird.',
  },
  {
    question: 'Welcher Teil macht aus dem Strom aus der Steckdose den richtigen Strom für den PC?',
    answers: ['Die Grafikkarte', 'Das Netzteil', 'Der Lüfter'],
    correct: 1,
    explanation: 'Das Netzteil wandelt die 230 Volt in sicheren, schwachen Strom um.',
  },
  {
    question: 'Wo bleiben deine Fotos und Spiele, auch wenn der PC aus ist?',
    answers: ['Im Arbeitsspeicher (RAM)', 'Auf der SSD / Festplatte', 'Im Prozessor'],
    correct: 1,
    explanation: 'Die SSD oder Festplatte ist wie ein Schrank – dort bleibt alles gespeichert.',
  },
  {
    question: 'Was macht ein Router?',
    answers: ['Er malt Bilder', 'Er verteilt das Internet im Haus', 'Er kühlt den Prozessor'],
    correct: 1,
    explanation: 'Der Router ist das Tor zum Internet und verteilt es an alle Geräte.',
  },
  {
    question: 'Wie viele Bits sind ein Byte?',
    answers: ['2', '8', '100'],
    correct: 1,
    explanation: '8 Bits ergeben 1 Byte – das reicht zum Beispiel für einen Buchstaben.',
  },
  {
    question: 'Was ist die Aufgabe der Grafikkarte?',
    answers: ['Bilder rechnen', 'Musik speichern', 'Das Internet aufbauen'],
    correct: 0,
    explanation: 'Die Grafikkarte rechnet Bilder aus und schickt sie an den Monitor.',
  },
  {
    question: 'Wie kommt das Internet ohne Kabel auf dein Handy?',
    answers: ['Über WLAN', 'Über ein Netzteil', 'Über den Arbeitsspeicher'],
    correct: 0,
    explanation: 'WLAN sendet unsichtbare Funkwellen durch die Luft.',
  },
  {
    question: 'Welcher Teil verbindet alle Bauteile im PC miteinander?',
    answers: ['Das Mainboard', 'Der Monitor', 'Der USB-Stick'],
    correct: 0,
    explanation: 'Das Mainboard ist wie eine Stadt mit Straßen – es verbindet alle Teile.',
  },
];
