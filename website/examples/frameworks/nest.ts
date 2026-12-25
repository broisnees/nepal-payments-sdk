import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Redirect,
  Req,
} from "@nestjs/common";
import { returnStatus, startCheckout } from "./payments";
import { requireUser } from "./auth"; // your session check

@Controller()
export class PaymentsController {
  @Post("api/checkout")
  @HttpCode(200)
  async checkout(
    @Req() request: unknown,
    @Body() body?: { orderId?: unknown; provider?: unknown },
  ) {
    const user = await requireUser(request);
    if (typeof body?.orderId !== "string") throw new BadRequestException();
    const action = await startCheckout(user.id, body.orderId, body.provider);
    if (!action) throw new NotFoundException();
    return action;
  }

  @Get("return/:attemptId")
  @Redirect()
  async return(@Param("attemptId") attemptId: string) {
    const status = await returnStatus(attemptId);
    if (!status) throw new NotFoundException();
    return { url: "/order?payment=" + status, statusCode: 303 };
  }
}
