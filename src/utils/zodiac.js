// Formatted by Razzaq-Formatter ✨

const ZODIAC_RACES = {
  Aries: 'Orc',
  Taurus: 'Dwarf',
  Gemini: 'Elf',
  Cancer: 'Merfolk',
  Leo: 'Gryphon',
  Virgo: 'Human',
  Libra: 'Angel',
  Scorpio: 'Vampire',
  Sagittarius: 'Centaur',
  Capricorn: 'Satyr',
  Aquarius: 'Gnome',
  Pisces: 'Fairy',
};

export function getZodiacSign(day, month) {
  if ((month == 1 && day >= 20) || (month == 2 && day <= 18)) return 'Aquarius';
  if ((month == 2 && day >= 19) || (month == 3 && day <= 20)) return 'Pisces';
  if ((month == 3 && day >= 21) || (month == 4 && day <= 19)) return 'Aries';
  if ((month == 4 && day >= 20) || (month == 5 && day <= 20)) return 'Taurus';
  if ((month == 5 && day >= 21) || (month == 6 && day <= 20)) return 'Gemini';
  if ((month == 6 && day >= 21) || (month == 7 && day <= 22)) return 'Cancer';
  if ((month == 7 && day >= 23) || (month == 8 && day <= 22)) return 'Leo';
  if ((month == 8 && day >= 23) || (month == 9 && day <= 22)) return 'Virgo';
  if ((month == 9 && day >= 23) || (month == 10 && day <= 22)) return 'Libra';
  if ((month == 10 && day >= 23) || (month == 11 && day <= 21))
    return 'Scorpio';
  if ((month == 11 && day >= 22) || (month == 12 && day <= 21))
    return 'Sagittarius';
  return 'Capricorn';
}

export function getRaceFromZodiac(zodiac) {
  return ZODIAC_RACES[zodiac] || 'Human';
}

export function calculateAgeAndBirthday(dobString) {
  const dob = new Date(dobString);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }

  let nextBirthday = new Date(
    today.getFullYear(),
    dob.getMonth(),
    dob.getDate()
  );
  if (today > nextBirthday) {
    nextBirthday.setFullYear(today.getFullYear() + 1);
  }
  const countdown = Math.ceil((nextBirthday - today) / (1000 * 60 * 60 * 24));

  return { age, countdown };
}
