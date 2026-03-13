import { successResponse } from "../../common/index.js";
import * as messageService from "./message.service.js";

export const sendMessageController = async (req, res, next) => {
    try {
        const { receiverId } = req.params;
        const { content } = req.body;
        
        // Handle attachments if they exist
        let attachments = [];
        if (req.files && req.files.length > 0) {
            attachments = req.files.map(file => {
                return `${req.protocol}://${req.get("host")}/${file.path.replace(/\\/g, "/")}`;
            });
        }

        // senderId will be from req.user if authenticated, otherwise undefined (anonymous)
        const senderId = req.user ? req.user._id : undefined;

        const message = await messageService.sendMessage({
            content,
            attachments,
            receiverId,
            senderId
        });

        return successResponse({
            res,
            statusCode: 201,
            message: "Message sent successfully",
            data: message,
        });
    } catch (error) {
        next(error);
    }
};

export const getMessagesController = async (req, res, next) => {
    try {
        const messages = await messageService.getMessages(req.user._id);
        return successResponse({
            res,
            statusCode: 200,
            message: "Messages fetched successfully",
            data: messages,
        });
    } catch (error) {
        next(error);
    }
};

export const getOneMessageController = async (req, res, next) => {
    try {
        const message = await messageService.getOneMessage(req.params.messageId, req.user._id);
        return successResponse({
            res,
            statusCode: 200,
            message: "Message fetched successfully",
            data: message,
        });
    } catch (error) {
        next(error);
    }
};

export const deleteMessageController = async (req, res, next) => {
    try {
        const result = await messageService.deleteMessage(req.params.messageId, req.user._id);
        return successResponse({
            res,
            statusCode: 200,
            message: result.message,
        });
    } catch (error) {
        next(error);
    }
};
