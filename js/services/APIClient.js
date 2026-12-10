import { ApiError } from '../utils/errors.js';

export class ApiClient {
    static async request(path, { method = 'GET', body} = {}){
        let response;

        try{
            response = await fetch(`/api${path}`, {
                method,
                headers: body === undefined ? undefined : {
                    'Content-Type': 'application/json'
                },
                body: body === undefined ? undefined : JSON.stringify(body)
            });

        } catch {
            throw new ApiError('Cannot reach the server. Is it running?', 0);
        }

        const data = await response.json().catch(() => ({}));
        if(!response.ok) throw new ApiError(data.message || 'Request failed', response.status);

        return data;
    }

}