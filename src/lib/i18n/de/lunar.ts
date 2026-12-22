export const lunar = {
  /** Die zehn Himmelsstämme; vietnamesische Eigennamen. */
  can: {
    giap: 'Giáp',
    at: 'Ất',
    binh: 'Bính',
    dinh: 'Đinh',
    mau: 'Mậu',
    ky: 'Kỷ',
    canh: 'Canh',
    tan: 'Tân',
    nham: 'Nhâm',
    quy: 'Quý',
  },
  /** Die zwölf Erdzweige; vietnamesische Eigennamen, das Tier steht unter `zodiac`. */
  chi: {
    rat: 'Tý',
    ox: 'Sửu',
    tiger: 'Dần',
    cat: 'Mão',
    dragon: 'Thìn',
    snake: 'Tỵ',
    horse: 'Ngọ',
    goat: 'Mùi',
    monkey: 'Thân',
    rooster: 'Dậu',
    dog: 'Tuất',
    pig: 'Hợi',
  },
  zodiac: {
    rat: 'Ratte',
    ox: 'Büffel',
    tiger: 'Tiger',
    cat: 'Katze',
    dragon: 'Drache',
    snake: 'Schlange',
    horse: 'Pferd',
    goat: 'Ziege',
    monkey: 'Affe',
    rooster: 'Hahn',
    dog: 'Hund',
    pig: 'Schwein',
  },
  star: {
    thanhLong: 'Thanh Long',
    minhDuong: 'Minh Đường',
    thienHinh: 'Thiên Hình',
    chuTuoc: 'Chu Tước',
    kimQuy: 'Kim Quỹ',
    baoQuang: 'Bảo Quang (Kim Đường)',
    bachHo: 'Bạch Hổ',
    ngocDuong: 'Ngọc Đường',
    thienLao: 'Thiên Lao',
    huyenVu: 'Huyền Vũ',
    tuMenh: 'Tư Mệnh',
    cauTran: 'Câu Trần',
  },
  phase: {
    new: 'Neumond',
    waxingCrescent: 'Zunehmende Sichel',
    firstQuarter: 'Erstes Viertel',
    waxingGibbous: 'Zunehmender Mond',
    full: 'Vollmond',
    waningGibbous: 'Abnehmender Mond',
    lastQuarter: 'Letztes Viertel',
    waningCrescent: 'Abnehmende Sichel',
  },
  format: {
    dayEarly: '{n}. Tag',
    dayMid: '15. Tag',
    dayLate: '{n}. Tag',
    month: '{n}. Mondmonat',
    monthLeap: '{n}. Mondmonat (Schaltmonat)',
    long: '{day} im {month}, Jahr {year}',
    short: '{day}. Tag im {month}. Mondmonat',
    shortLeap: '{day}. Tag im {month}. Mondmonat (Schaltmonat)',
  },
  rating: {
    good: 'Günstiger Tag',
    mixed: 'Mit Vorbehalt',
    avoid: 'Eher meiden',
  },
  ratingHint: {
    good: 'Hoàng đạo, und am Tag selbst spricht kein Vorbehalt dagegen.',
    mixed: 'Ein traditioneller Vorbehalt spricht gegen diesen Tag.',
    avoid: 'Nach altem Brauch würde man für eine Hochzeit einen anderen Tag wählen.',
  },
  label: {
    rating: 'So entsteht das Urteil',
    lunarDate: 'Mondkalender',
    star: 'Stern des Tages',
    hours: 'Günstige Stunden',
    tamNuong: 'Tam-Nương-Tag',
    nguyetKy: 'Nguyệt-Kỵ-Tag',
    clash: 'Xung tuổi (Gegenzeichen)',
    tet: 'Tết',
    month7: '7. Mondmonat',
    kimLau: 'Kim Lâu',
  },
  /** Alter der Braut nach vietnamesischer Zählung; gilt für ein ganzes Mondjahr. */
  kimLau: {
    affected:
      'Die Braut ist im Mondjahr {year} nach vietnamesischer Zählung {n}. Das gilt für das ganze Jahr. Viele Familien achten darauf und kennen Auswege, fragt eure Eltern.',
    free: 'Kein Kim-Lâu-Alter der Braut ({n})',
  },
  explain: {
    calendar:
      'Der vietnamesische Mondkalender (âm lịch) beginnt jeden Monat mit dem Neumond. Etwa alle drei Jahre kommt ein Schaltmonat dazu. Viele Familien wählen Festtage nach diesem Kalender.',
    canChi:
      'Jahre, Monate und Tage tragen Namen aus einem Kreis von 60 Paaren: einem von zehn Stämmen (can) und einem von zwölf Tierkreiszeichen (chi). In Vietnam steht die Katze, wo China den Hasen hat.',
    star:
      'Zwölf Sterne wechseln sich als Hüter der Tage ab. Sechs gelten als günstig (hoàng đạo, „gelber Pfad“), sechs als ungünstig (hắc đạo, „schwarzer Pfad“).',
    hours:
      'Auch innerhalb eines Tages gelten sechs der zwölf Doppelstunden als günstig (giờ hoàng đạo). Gern legt man das Abholen der Braut und die Zeremonie am Ahnenaltar in eine davon.',
    tamNuong:
      'Der 3., 7., 13., 18., 22. und 27. Tag des Mondmonats sind nach „drei Damen“ aus alten Legenden benannt. Viele beginnen an diesen Tagen nichts Wichtiges und heiraten nicht.',
    nguyetKy:
      'Der 5., 14. und 23. Tag des Mondmonats gelten als Tage, die man meidet. Ihre Ziffern ergeben jeweils fünf. Der Volksmund rät dann von Reisen und Geschäften ab.',
    clash:
      'Im Tierkreis steht jedem Zeichen eines gegenüber, etwa der Ratte das Pferd. Trägt der Tag das Gegenzeichen eures Geburtsjahres, spricht man von xung tuổi. Es zählt das Mondjahr: Wer im Januar oder Februar vor Tết geboren ist, gehört zum Vorjahr.',
    tet: 'Die Familien sind unter sich, vieles ist geschlossen.',
    month7: 'Viele Familien heiraten dann nicht.',
    kimLau:
      'Kim Lâu betrifft das Alter der Braut. Man zählt tuổi mụ: Mondjahr der Hochzeit minus Mondjahr der Geburt, plus eins. Bleibt beim Teilen durch 9 der Rest 1, 3, 6 oder 8, gilt das ganze Jahr als ungünstig. In das Urteil über einzelne Tage fließt das nicht ein.',
    rating:
      'Günstig: ein Hoàng-đạo-Tag ohne Vorbehalt. Mit Vorbehalt: hắc đạo, Tam Nương, Nguyệt Kỵ, die Tage um Tết (28.12. bis 5.1. im Mondkalender) oder der 7. Mondmonat. Eher meiden: zwei dieser Punkte zugleich oder ein Gegenzeichen zu einem von euch.',
  },
  tradition:
    'Tradition, keine Vorschrift. Familien und Kalender gewichten diese Regeln unterschiedlich. Fragt eure Eltern, was euch gemeinsam wichtig ist.',
};
