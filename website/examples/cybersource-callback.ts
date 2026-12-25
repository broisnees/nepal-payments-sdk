import express from "express";
import { PaymentError } from "nepal-payments-sdk";
import { settle } from "./payments.ts";

export const cybersourceCallback = express.Router();

cybersourceCallback.post(
  "/callbacks/cybersource",
  express.text({ type: "application/x-www-form-urlencoded", limit: "64kb" }),
  async (req, res) => {
    const params = new URLSearchParams(req.body);
    const fields = Object.fromEntries(params);
    // Reject a repeated field instead of guessing which value was signed.
    if (Object.keys(fields).length !== params.size)
      return void res.sendStatus(400);

    try {
      const status = await settle(fields.req_reference_number ?? "", fields);
      res.sendStatus(status ? 200 : 404);
    } catch (error) {
      if (!(error instanceof PaymentError)) throw error;
      res.sendStatus(400);
    }
  },
);
