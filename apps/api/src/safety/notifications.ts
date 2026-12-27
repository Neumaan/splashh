import { site } from "@saas/config/site";

import {
  sendPlainEmail,
  type EmailLogger,
  type ResendEnv,
  type ResendPoster,
} from "../email/resend-rest";
import { apiTranslator } from "../messages";

export interface SafetyNotifierOptions {
  readonly emailEnv?: ResendEnv | undefined;
  readonly emailPost?: ResendPoster | undefined;
  readonly logger?: EmailLogger | undefined;
}

export class SafetyNotifier {
  private readonly emailEnv: ResendEnv | undefined;
  private readonly emailPost: ResendPoster | undefined;
  private readonly logger: EmailLogger | undefined;

  constructor(options: SafetyNotifierOptions) {
    this.emailEnv = options.emailEnv;
    this.emailPost = options.emailPost;
    this.logger = options.logger;
  }

  private async send(input: {
    readonly email: string;
    readonly subject: string;
    readonly text: string;
  }): Promise<void> {
    if (this.emailEnv === undefined) {
      return;
    }
    await sendPlainEmail(
      { to: input.email, subject: input.subject, text: input.text },
      this.emailEnv,
      this.logger,
      this.emailPost,
    );
  }

  async notifyAppealDecision(input: {
    readonly email: string;
    readonly decision: "approved" | "rejected";
    readonly destination: string;
    readonly slug: string;
    readonly reason: string;
  }): Promise<void> {
    const approved = input.decision === "approved";
    const subjectKey = approved
      ? "safety.appealApprovedSubject"
      : "safety.appealRejectedSubject";
    const bodyKey = approved
      ? "safety.appealApprovedBody"
      : "safety.appealRejectedBody";
    await this.send({
      email: input.email,
      subject: apiTranslator.format(subjectKey, { productName: site.name }),
      text: apiTranslator.format(bodyKey, {
        destination: input.destination,
        slug: input.slug,
        reason: input.reason,
      }),
    });
  }

  async notifyLinkDisabled(input: {
    readonly email: string;
    readonly slug: string;
    readonly destination: string;
  }): Promise<void> {
    await this.send({
      email: input.email,
      subject: apiTranslator.format("safety.linkDisabledSubject", {
        productName: site.name,
        slug: input.slug,
      }),
      text: apiTranslator.format("safety.linkDisabledBody", {
        destination: input.destination,
        slug: input.slug,
      }),
    });
  }
}
