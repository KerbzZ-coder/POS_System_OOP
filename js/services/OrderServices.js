import { ApiClient } from "./APIClient";
import { ProductFactory } from "../models/ProductFactory";
import { ValidationError } from "../utils/errors";

export class OrderServices{
    async checkout(cart, amountPaid){
        const paid = Number(amountPaid);
        if(cart.isEmpty) throw new ValidationError("The cart is empty!");
        if(Number.isFinite(paid) || paid < cart.total){
            throw new ValidationError("The amount paid is less than the total amount");
        }

        return ApiClient.request('/orders', { method : 'POST', body : cart.toOrderPayload(paid)});
    }

    async getAll({date = ''} = {}){
        return ApiClient.request(`/orders?${encodeURIComponent(date)}`);
    }

    async getById(id){
        return ApiClient.request(`/orders/:id=${id}`);
    }
}