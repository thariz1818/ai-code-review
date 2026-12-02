def withdraw(balance, amount):
    if amount <= balance:
        balance += amount
        return balance
    return "Insufficient funds"

current_balance = 1000
new_balance = withdraw(current_balance, 200)

print("New balance:", new_balance)
