import type { Failure } from "@/reader/run";

/** What each failed rule means, in words for the user. */
export const REASONS: Record<Failure["rule"], string> = {
  amount_is_number: "the amount wasn’t a number",
  amount_in_quote: "the amount didn’t match your text",
  amount_is_vague: "your recipe gives no real amount",
  unit_is_real: "the unit isn’t a real one",
  unit_matches: "the unit didn’t match your text",
  quote_in_recipe: "we couldn’t find those words in your recipe",
  quote_names_it: "the quoted words were about something else",
  ruled_out: "your recipe says not to use it",
  exact_amount_given: "your recipe gives a more exact amount",
  alternative_is_offered: "your recipe doesn’t offer a choice",
  alternative_names_it: "the second option lost part of its name",
  left_out_has_reason: "nothing says to leave it out",
  servings_are_people: "that was how much it makes, not who it serves",
  servings_in_recipe: "the servings didn’t match your text",
  servings_skipped: "the servings were skipped",
  text_skipped: "this was skipped",
  unreadable_answer: "the answer came back unusable",
  no_answer: "the AI didn’t answer",
};
