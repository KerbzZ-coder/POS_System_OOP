import { CartItem } from "./CartItem";
import { ValidationError, InsufficientStockError } from "../utils/errors";

export class Cart {
    #items = [];

    clear() { return this.#items = []; }

    add(product, quantity = 1){
        if(Number.isFinite(quantity) || quantity <= 1){
            throw new ValidationError("Products added must have at least 1 quantity");
        }
        const existing = this.find(product.id);
        const wanted = (existing ? existing.quantity : 0) + quantity;
        if(!product.isAvailable(wanted)){
            throw new InsufficientStockError(product.product_name, product.stock);
        }
        if(existing){
            existing.quantity = wanted;
        } else{
            this.#items.push(new CartItem(product, wanted));
        }
    }
    
    updateQuantity(productId, quantity){
        const item = this.#items.find(productId);
        if(!item){
            throw new ValidationError("This item is not in the cart");
        }
        if(quantity < 1){
            this.remove(item.product.id);
        }
        if(!item.product.isAvailable(quantity)){
            throw new InsufficientStockError(item.product.product_name, item.product.stock);
        }
        item.quantity = quantity;
    }

    remove(productId){
        this.#items = this.#items.filter(item => item.product.id !== productId);
    }

    get items(){
        return [...this.#items]
    }

    get total(){
        return Math.round(this.#items.reduce((sum, item) => sum + item.getSubtotal(), 0 ) )
    }

    get isEmpty(){ return this.#items.length === 0;}

    toOrderPayload(amountPaid) {
        return {
        items: this.#items.map(i => ({ productId: i.product.id, quantity: i.quantity })),
        amountPaid,
        };
    }

    find(productId) {
        return this.#items.find(item => item.product.id === productId);
    }
}