// The auction taxonomy. Bounded and shared so the seeder, the index refresher,
// and the load generator all agree on the category set.
export const INTENT_CATEGORIES = [
  "travel.flight_search",
  "travel.hotel_search",
  "data.weather_lookup",
  "data.geocode",
  "payments.checkout_route",
  "compute.gpu_burst",
  "social.feed_rank",
  "game.matchmaking",
  "media.recommendation",
  "search.product_compare",
  "agent.tool_select",
  "logistics.route_quote",
  "entertainment.stream_pick",
  "content.licensing_check",
] as const;

export type IntentCategory = (typeof INTENT_CATEGORIES)[number];
