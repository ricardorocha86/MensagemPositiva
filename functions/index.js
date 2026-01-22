const functions = require("firebase-functions");
const admin = require("firebase-admin");
const stripe = require("stripe")(functions.config().stripe.secret_key || process.env.STRIPE_SECRET_KEY);

admin.initializeApp();

// 1. Função para criar o PaymentIntent de PIX
exports.createPixPayment = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "O usuário deve estar logado.");
    }

    const email = context.auth.token.email;

    try {
        const paymentIntent = await stripe.paymentIntents.create({
            amount: 200, // R$ 2,00
            currency: "brl",
            payment_method_types: ["pix"],
            payment_method_options: {
                pix: {
                    expires_in_seconds: 3600, // 1 hora
                },
            },
            metadata: {
                user_email: email,
            },
        });

        // Criar registro pendente no Firestore
        await admin.firestore()
            .collection("users")
            .doc(email)
            .collection("payments")
            .doc(paymentIntent.id)
            .set({
                status: "pending",
                amount: 200,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });

        return {
            paymentIntentId: paymentIntent.id,
            copyPasteCode: paymentIntent.next_action.pix_display_qr_code.data,
            qrCodeUrl: `https://chart.googleapis.com/chart?cht=qr&chs=250x250&chl=${encodeURIComponent(paymentIntent.next_action.pix_display_qr_code.data)}`,
        };
    } catch (error) {
        console.error("Erro ao criar pagamento Stripe:", error);
        throw new functions.https.HttpsError("internal", error.message);
    }
});

// 2. Webhook do Stripe para confirmar o pagamento
exports.stripeWebhook = functions.https.onRequest(async (req, res) => {
    const sig = req.headers["stripe-signature"];
    const endpointSecret = functions.config().stripe.webhook_secret || process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
        event = stripe.webhooks.constructEvent(req.rawBody, sig, endpointSecret);
    } catch (err) {
        console.error("Erro na verificação do Webhook:", err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle the event
    if (event.type === "payment_intent.succeeded") {
        const paymentIntent = event.data.object;
        const email = paymentIntent.metadata.user_email;

        if (email) {
            await admin.firestore()
                .collection("users")
                .doc(email)
                .collection("payments")
                .doc(paymentIntent.id)
                .update({
                    status: "succeeded",
                    paidAt: admin.firestore.FieldValue.serverTimestamp(),
                });

            console.log(`Pagamento confirmado para ${email}`);
        }
    }

    res.json({ received: true });
});
