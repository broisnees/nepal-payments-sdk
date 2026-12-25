app.post(
  "/callbacks/cybersource",
  express.text({ type: "application/x-www-form-urlencoded", limit: "64kb" }),
  async (req, res) => {
    const url = "https://shop.example" + req.url;
    const request = new Request(url, { method: "POST", body: req.body });
    res.sendStatus((await cybersourceCallback(request)).status);
  },
);
