async function processPayment(paymentId, amount) {
    await paymentGateway.charge(paymentId, amount);

    db.payments.update(paymentId, {
        status: "completed",
        amount: amount
    });

    return { success: true };
}
