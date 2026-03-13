import { MessageModel, UserModel, dbRepository } from "../../db/index.js";
import { throwError } from "../../common/index.js";

export const sendMessage = async ({ content, attachments, receiverId, senderId }) => {
    // 1. Check if receiver exists
    const receiver = await dbRepository.findById(UserModel, receiverId);
    if (!receiver) {
        return throwError("Receiver not found", 404);
    }

    // 2. Validate that at least content or attachments exist
    if (!content && (!attachments || attachments.length === 0)) {
        return throwError("Message content or attachments are required", 400);
    }

    // 3. Create message
    const message = await dbRepository.create(MessageModel, {
        content,
        attachments,
        receiverId,
        senderId
    });

    return message;
};

export const getMessages = async (userId) => {
    return await dbRepository.findAll(MessageModel, { receiverId: userId }, {
        sort: { createdAt: -1 }
    });
};

export const getOneMessage = async (messageId, userId) => {
    const message = await dbRepository.findOne(MessageModel, {
        _id: messageId,
        receiverId: userId
    });

    if (!message) {
        return throwError("Message not found or you don't have permission to view it", 404);
    }

    return message;
};

export const deleteMessage = async (messageId, userId) => {
    const result = await dbRepository.deleteOne(MessageModel, {
        _id: messageId,
        receiverId: userId // Ensure user can only delete their own messages
    });

    if (!result) {
        return throwError("Message not found or you don't have permission to delete it", 404);
    }

    return { message: "Message deleted successfully" };
};
