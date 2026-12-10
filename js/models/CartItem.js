export class CartItem {
    constructor(product, quantity){
        this.product = product, 
        this.quantity = quantity
    }

    getSubtotal() {return this.product.calculateTotal(this.quantity); }

}