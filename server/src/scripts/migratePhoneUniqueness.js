require('dotenv').config();

const mongoose = require('mongoose');
mongoose.set('autoIndex', false);

const connectDB = require('../config/db');
const User = require('../models/User');
const Provider = require('../models/Provider');
const PendingRegistration = require('../models/PendingRegistration');
const { normalizePhoneNumber } = require('../utils/phoneNumber');

const PHONE_INDEX_NAME = 'phone_number_global_unique';
const PENDING_PHONE_INDEX_NAME = 'pending_phone_number_unique';
const applyChanges = process.argv.includes('--apply');

const main = async () => {
    try {
        await connectDB();

        const [users, providers, pendingRegistrations] = await Promise.all([
            User.find({})
                .select('id email phone_number contact_details phone_verified')
                .lean(),
            Provider.find({ user_id: { $exists: true, $ne: '' } })
                .select('id user_id work_phone')
                .lean(),
            PendingRegistration.find({ phone_number: { $exists: true, $nin: ['', null] } })
                .select('id email phone_number work_phone')
                .lean()
        ]);

        const usersById = new Map(users.map((user) => [user.id, user]));
        for (const provider of providers) {
            const user = usersById.get(provider.user_id);
            if (user && !user.phone_number && !user.contact_details?.phone_number && provider.work_phone) {
                user.phone_number = provider.work_phone;
            }
        }

        const owners = new Map();
        const problems = [];
        const userUpdates = [];
        const providerUpdates = [];
        const pendingUpdates = [];

        const inspectPhone = (record, type, updates, sourcePhone = record.phone_number) => {
            const normalized = normalizePhoneNumber(sourcePhone);
            if (!normalized) {
                problems.push(`${type} ${record.id} (${record.email}) has an invalid phone: ${sourcePhone}`);
                return;
            }

            const previousOwner = owners.get(normalized);
            if (previousOwner) {
                problems.push(`${normalized} is used by ${previousOwner} and ${type} ${record.id} (${record.email})`);
            } else {
                owners.set(normalized, `${type} ${record.id} (${record.email})`);
            }

            const update = { phone_number: normalized };
            let needsUpdate = record.phone_number !== normalized;
            if (type === 'User') {
                if (
                    record.contact_details?.phone_number &&
                    normalizePhoneNumber(record.contact_details.phone_number) !== normalized
                ) {
                    update['contact_details.phone_number'] = normalized;
                    needsUpdate = true;
                }
                if (record.phone_verified === undefined) {
                    update.phone_verified = false;
                    needsUpdate = true;
                }
            } else if (record.work_phone) {
                update.work_phone = normalized;
                needsUpdate = needsUpdate || record.work_phone !== normalized;
            }

            if (needsUpdate) {
                updates.push({ updateOne: { filter: { id: record.id }, update: { $set: update } } });
            }
        };

        users.forEach((user) => {
            const sourcePhone = user.phone_number || user.contact_details?.phone_number;
            if (!sourcePhone) {
                if (user.phone_verified !== false) {
                    userUpdates.push({
                        updateOne: { filter: { id: user.id }, update: { $set: { phone_verified: false } } }
                    });
                }
                return;
            }
            inspectPhone(user, 'User', userUpdates, sourcePhone);
        });
        providers.forEach((provider) => {
            const user = usersById.get(provider.user_id);
            const userPhone = user?.phone_number || user?.contact_details?.phone_number;
            const normalizedUserPhone = normalizePhoneNumber(userPhone);
            if (normalizedUserPhone && provider.work_phone !== normalizedUserPhone) {
                providerUpdates.push({
                    updateOne: {
                        filter: { id: provider.id },
                        update: { $set: { work_phone: normalizedUserPhone } }
                    }
                });
            }
        });
        pendingRegistrations.forEach((pending) => inspectPhone(pending, 'Pending registration', pendingUpdates));

        if (problems.length) {
            console.error('Phone migration stopped. Resolve these records before applying the global unique index:');
            problems.forEach((problem) => console.error(`- ${problem}`));
            process.exitCode = 1;
            return;
        }

        console.log(`Validated ${users.length} users, ${providers.length} provider profiles, and ${pendingRegistrations.length} pending phone numbers.`);
        if (!applyChanges) {
            console.log('Dry run only. Review the results, then rerun with --apply to normalize numbers and create indexes.');
            return;
        }

        if (userUpdates.length) await User.bulkWrite(userUpdates);
        if (providerUpdates.length) await Provider.bulkWrite(providerUpdates);
        if (pendingUpdates.length) await PendingRegistration.bulkWrite(pendingUpdates);

        const userPhoneIndexes = (await User.collection.indexes()).filter(
            (index) => Object.keys(index.key).length === 1 && index.key.phone_number === 1
        );
        for (const index of userPhoneIndexes) {
            if (index.name !== PHONE_INDEX_NAME) await User.collection.dropIndex(index.name);
        }
        await User.collection.createIndex(
            { phone_number: 1 },
            {
                name: PHONE_INDEX_NAME,
                unique: true,
                partialFilterExpression: { phone_number: { $type: 'string', $gt: '' } }
            }
        );

        const pendingPhoneIndexes = (await PendingRegistration.collection.indexes()).filter(
            (index) => Object.keys(index.key).length === 1 && index.key.phone_number === 1
        );
        for (const index of pendingPhoneIndexes) {
            if (index.name !== PENDING_PHONE_INDEX_NAME) await PendingRegistration.collection.dropIndex(index.name);
        }
        await PendingRegistration.collection.createIndex(
            { phone_number: 1 },
            {
                name: PENDING_PHONE_INDEX_NAME,
                unique: true,
                partialFilterExpression: { phone_number: { $type: 'string', $gt: '' } }
            }
        );

        console.log('Phone numbers normalized and global unique indexes created.');
    } catch (error) {
        console.error('Phone uniqueness migration failed:', error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

main();
