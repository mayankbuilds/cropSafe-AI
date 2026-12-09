/**
 * @typedef {'en' | 'hi' | 'bn'} LanguageCode
 * @typedef {{ timeLabel: string, tempC: number, rainPct: number, windKmh: number, status: 'safe' | 'caution' | 'avoid' }} HourlySlot
 * @typedef {{ districtId: string, districtName: string, state: string, temperatureC: number, rainProbabilityPct: number, windSpeedKmh: number, source: string, hourlyWindows?: HourlySlot[] }} WeatherData
 * @typedef {{ id: string, title: string, districtId: string, language: LanguageCode, cropHint: string, message: string }} DemoScenario
 * @typedef {{ name: string, state?: string, latitude: number, longitude: number }} CustomLocation
 * @typedef {{ name: string, mimeType: string, base64Data: string }} AttachmentItem
 * @typedef {{ code: string, severity: string, title: string, detail: string }} HazardItem
 * @typedef {{ status: string, claim: string, evidenceQuote?: string }} FactItem
 * @typedef {{ name: string, number: string, purpose: string, hours: string, telUri: string }} ContactItem
 * @typedef {{ summary: string, steps: string[] }} CardTranslation
 * @typedef {{ id: string, severity: string, groundingScorePct: number, mode: string, requiresRiskAck: boolean, riskAcknowledged: boolean, cropOrContext: string, summary: string, auditHash: string, smsText: string, icsEvent: string, weather: WeatherData, hazards: HazardItem[], facts?: FactItem[], contacts: ContactItem[], translations: Record<LanguageCode, CardTranslation> }} ActionCardData
 * @typedef {{ language: LanguageCode, demos: DemoScenario[], attachments: AttachmentItem[], currentCard: ActionCardData | null, customLocation: CustomLocation | null, mediaRecorder: MediaRecorder | null, audioChunks: Blob[] }} AppState
 */
export {};
