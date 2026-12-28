/* Fichier produit par scripts/potions.py : ne pas modifier à la main.
   Source : fichiers et code de Minecraft Java 26.3. */
'use strict';

const VERSION_JEU = "26.3";
const TEMPS = 400;              // durée d'une préparation, en vingtièmes de seconde
const UTILISATIONS = 20;        // préparations par poudre de blaze
const PART_PERSISTANTE = 0.25;  // durée d'une potion persistante, par rapport à la potion normale

/* Effets : nom, durée en vingtièmes de seconde (1 : immédiat), niveau moins 1. */
const EFFETS = {
  water: [],
  mundane: [],
  thick: [],
  awkward: [],
  night_vision: [["Vision nocturne", 3600, 0]],
  long_night_vision: [["Vision nocturne", 9600, 0]],
  invisibility: [["Invisibilité", 3600, 0]],
  long_invisibility: [["Invisibilité", 9600, 0]],
  leaping: [["Sauts améliorés", 3600, 0]],
  long_leaping: [["Sauts améliorés", 9600, 0]],
  strong_leaping: [["Sauts améliorés", 1800, 1]],
  fire_resistance: [["Résistance au feu", 3600, 0]],
  long_fire_resistance: [["Résistance au feu", 9600, 0]],
  swiftness: [["Rapidité", 3600, 0]],
  long_swiftness: [["Rapidité", 9600, 0]],
  strong_swiftness: [["Rapidité", 1800, 1]],
  slowness: [["Lenteur", 1800, 0]],
  long_slowness: [["Lenteur", 4800, 0]],
  strong_slowness: [["Lenteur", 400, 3]],
  turtle_master: [["Lenteur", 400, 3], ["Résistance", 400, 2]],
  long_turtle_master: [["Lenteur", 800, 3], ["Résistance", 800, 2]],
  strong_turtle_master: [["Lenteur", 400, 5], ["Résistance", 400, 3]],
  water_breathing: [["Respiration aquatique", 3600, 0]],
  long_water_breathing: [["Respiration aquatique", 9600, 0]],
  healing: [["Soin instantané", 1, 0]],
  strong_healing: [["Soin instantané", 1, 1]],
  harming: [["Dégâts instantanés", 1, 0]],
  strong_harming: [["Dégâts instantanés", 1, 1]],
  poison: [["Poison", 900, 0]],
  long_poison: [["Poison", 1800, 0]],
  strong_poison: [["Poison", 432, 1]],
  regeneration: [["Régénération", 900, 0]],
  long_regeneration: [["Régénération", 1800, 0]],
  strong_regeneration: [["Régénération", 450, 1]],
  strength: [["Force", 3600, 0]],
  long_strength: [["Force", 9600, 0]],
  strong_strength: [["Force", 1800, 1]],
  weakness: [["Faiblesse", 1800, 0]],
  long_weakness: [["Faiblesse", 4800, 0]],
  luck: [["Chance", 6000, 0]],
  slow_falling: [["Chute lente", 1800, 0]],
  long_slow_falling: [["Chute lente", 4800, 0]],
  wind_charged: [["Souffle", 3600, 0]],
  weaving: [["Tissage", 3600, 0]],
  oozing: [["Viscosité", 3600, 0]],
  infested: [["Infestation", 3600, 0]],
};

/* Nom anglais de chaque effet. */
const ANGLAIS = {"Vision nocturne": "Night Vision", "Invisibilité": "Invisibility", "Sauts améliorés": "Jump Boost", "Résistance au feu": "Fire Resistance", "Rapidité": "Speed", "Lenteur": "Slowness", "Résistance": "Resistance", "Respiration aquatique": "Water Breathing", "Soin instantané": "Instant Health", "Dégâts instantanés": "Instant Damage", "Poison": "Poison", "Régénération": "Regeneration", "Force": "Strength", "Faiblesse": "Weakness", "Chance": "Luck", "Chute lente": "Slow Falling", "Souffle": "Wind Charged", "Tissage": "Weaving", "Viscosité": "Oozing", "Infestation": "Infested"};
