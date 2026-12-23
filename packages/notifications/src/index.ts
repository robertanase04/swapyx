export {
  logTransport,
  memoryTransport,
  resendTransport,
  transportFromEnv,
  type EmailMessage,
  type EmailTransport,
} from "./transport";
export {
  escapeHtml,
  renderHtml,
  renderText,
  type EmailContent,
} from "./layout";
export {
  renderTemplate,
  templates,
  type EmailCategory,
  type TemplateData,
  type TemplateId,
} from "./templates";
export {
  EMAIL_DEFAULTS,
  emailEnabled,
  loadRecipient,
  readUnsubscribeToken,
  setEmailEnabled,
  unsubscribeToken,
  type Recipient,
} from "./preferences";
export {
  pruneEmailDeliveries,
  sendTemplate,
  sendToUser,
  type MailContext,
  type SendResult,
} from "./send";
export {
  handleEvent,
  MESSAGE_EMAIL_WINDOW_MS,
  sendExpiryReminders,
  sendMembershipReminders,
  sendReviewReminders,
  sendTripReminders,
} from "./dispatch";
export { sendNewMatches } from "./matches";
export { sendPointsAlarm } from "./points-alarm";
export { runSteps, scheduledJobs, type JobsResult } from "./jobs";
export { wordsIn, type Words } from "./words";
