/**
 * Company job boards to scan. All three providers publish open roles through
 * a public API that needs no key. To add a company, open its careers page and
 * copy the name from the URL, e.g. boards.greenhouse.io/<board>.
 */
export type Board = {
  provider: "greenhouse" | "lever" | "ashby";
  board: string;
  company: string;
};

export const BOARDS: Board[] = [
  { provider: "greenhouse", board: "postman", company: "Postman" },
  { provider: "greenhouse", board: "phonepe", company: "PhonePe" },
  { provider: "greenhouse", board: "groww", company: "Groww" },
  { provider: "greenhouse", board: "inmobi", company: "InMobi" },
  { provider: "greenhouse", board: "razorpaysoftwareprivatelimited", company: "Razorpay" },
  { provider: "greenhouse", board: "stripe", company: "Stripe" },
  { provider: "greenhouse", board: "databricks", company: "Databricks" },
  { provider: "greenhouse", board: "rubrik", company: "Rubrik" },
  { provider: "greenhouse", board: "mongodb", company: "MongoDB" },
  { provider: "greenhouse", board: "cloudflare", company: "Cloudflare" },
  { provider: "lever", board: "cred", company: "CRED" },
  { provider: "lever", board: "meesho", company: "Meesho" },
  { provider: "lever", board: "paytm", company: "Paytm" },
  { provider: "lever", board: "upstox", company: "Upstox" },
  { provider: "ashby", board: "openai", company: "OpenAI" },
  { provider: "ashby", board: "notion", company: "Notion" },
];
