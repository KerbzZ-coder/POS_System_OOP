export class CartItem {
  constructor(product, quantity) {
    this.product = product;
    this.quantity = quantity;
  }
  

  get subtotal() {
    return this.product.calculateTotal(this.quantity);
  }
}