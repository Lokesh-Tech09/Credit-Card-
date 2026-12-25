// Cards name their shopping rewards by store, so "shopping" uses the card's best shopping rate.
const SHOPPING_KEYS = ['shopping', 'online', 'amazon', 'flipkart'];

function rateFor(rules, category) {
  const fallback = rules.other ?? 0.5;
  if (category !== 'shopping') return rules[category] ?? fallback;
  const rates = SHOPPING_KEYS.map(key => rules[key]).filter(rate => rate !== undefined);
  return rates.length ? Math.max(...rates) : fallback;
}

function calculateYearlyBenefit(card, profile) {
  // Simple heuristic for calculating cashback mapping.
  // Profile: { shopping: 10000, travel: 5000, fuel: 3000, bills: 4000 }
  // card.cashback_rules = {"amazon": 5, "travel": 1, "fuel": 1.5, "other": 0.5}
  let totalCashback = 0;
  
  const rules = card.cashback_rules || {};
  let totalSpend = 0;
  
  if (profile) {
    for (const [cat, spend] of Object.entries(profile)) {
      totalSpend += spend;
      
      const pct = rateFor(rules, cat);
      totalCashback += (spend * 12) * (pct / 100);
    }
  }

  // Fees
  const fees = card.annual_fee;
  
  // Net Benefit
  const netBenefit = totalCashback - fees;
  return {
    totalCashback,
    fees,
    netBenefit
  };
}

// A dedicated fuel card beats a card with extra fuel rewards,
// which beats a card that only waives the fuel surcharge.
function fuelScore(card) {
  if (card.type.toLowerCase().includes('fuel')) return 9;
  if (card.cashback_rules && card.cashback_rules.fuel) return 7;
  return card.fuel_benefits && card.fuel_benefits !== 'None' ? 5 : 2;
}

function calculateScore(card, priorities, profile, income, creditScore) {
  // priorities = { cashback: 5, rewards: 5, travel: 5, fuel: 5, insurance: 5 }
  // Simulate an internal static scoring logic that uses weights and the dynamic inputs.
  let score = 0;
  
  // Static scores based on keywords in card type/details.
  const staticScores = {
    cashback: card.type.toLowerCase().includes('cashback') ? 9 : 3,
    rewards: card.type.toLowerCase().includes('rewards') ? 8 : 4,
    travel: card.type.toLowerCase().includes('travel') ? 8 : 2,
    fuel: fuelScore(card),
    insurance: card.insurance_details !== 'None' ? 7 : 1
  };

  let totalWeight = 0;
  for (const [key, weightVal] of Object.entries(priorities)) {
    const weight = parseInt(weightVal) || 0;
    score += (staticScores[key] || 0) * weight;
    totalWeight += weight;
  }
  
  let finalScore = totalWeight > 0 ? (score / totalWeight) : 0;
  
  // Eligibility match modifier
  if (creditScore && creditScore < card.eligibility_score_min) {
    finalScore -= 3; // Huge penalty for low scrobe
  }

  return Math.min(Math.max(finalScore, 0), 10);
}

const getRankedCards = (cards, preferences, profile, income, creditScore) => {
  return cards.map(card => {
    const calc = calculateYearlyBenefit(card, profile);
    const score = calculateScore(card, preferences, profile, income, creditScore);
    return {
      ...card,
      calc,
      score: score.toFixed(1)
    };
  }).sort((a, b) => b.score - a.score);
};

module.exports = {
  getRankedCards
};
